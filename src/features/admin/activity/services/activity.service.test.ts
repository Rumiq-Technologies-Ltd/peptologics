import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import type { Item } from "@/lib/dynamodb/entities";

import type { AuditQuery, AuditQueryResult } from "./activity.repository";
import {
  ACTIVITY_PAGE_SIZE,
  createActivityService,
  decodeCursor,
  encodeCursor,
  toEntry,
} from "./activity.service";

function audit(n: number, over: Record<string, unknown> = {}): Item {
  const stamp = `2026-12-02T10:${String(59 - (n % 60)).padStart(2, "0")}:00.000Z`;
  return {
    PK: "AUDIT#2026-12",
    SK: `${stamp}#${n}`,
    id: `id-${n}`,
    timestamp: stamp,
    actor_email: "owner@example.com",
    actor_role: "owner",
    action: "product_updated",
    target: "prod-1",
    ...over,
  } as Item;
}

let queries: AuditQuery[];
let pages: AuditQueryResult[];
const repository = {
  queryMonth: vi.fn(async (query: AuditQuery) => {
    queries.push(query);
    return pages.shift() ?? { items: [], lastKey: undefined };
  }),
};

function service() {
  return createActivityService({
    repository,
    productNames: async () => new Map([["prod-1", "BPC-157 5 mg"]]),
  });
}

beforeEach(() => {
  queries = [];
  pages = [];
  repository.queryMonth.mockClear();
});

describe("list", () => {
  it("rejects a bad month, area and cursor without reading", async () => {
    expect(await service().list({ month: "2026-13" })).toMatchObject({ success: false });
    expect(await service().list({ month: "2026-12", area: "nope" })).toMatchObject({
      success: false,
    });
    expect(await service().list({ month: "2026-12" }, "garbage")).toMatchObject({ success: false });
    // A cursor from another month is refused too.
    const other = encodeCursor({ PK: "AUDIT#2026-11", SK: "x" });
    expect(await service().list({ month: "2026-12" }, other)).toMatchObject({ success: false });
    expect(repository.queryMonth).not.toHaveBeenCalled();
  });

  it("reads one month with a Query and shows readable entries", async () => {
    pages = [{ items: [audit(1)], lastKey: undefined }];
    const result = await service().list({ month: "2026-12" });

    expect(result).toMatchObject({ success: true });
    if (!result.success) return;
    expect(queries[0]).toMatchObject({ month: "2026-12" });
    expect(result.data.entries[0]).toMatchObject({
      actorEmail: "owner@example.com",
      areaLabel: "Products",
      actionLabel: "Product updated",
      subject: "BPC-157 5 mg",
      href: "/admin/products/prod-1",
    });
    expect(result.data.nextCursor).toBeNull();
  });

  it("passes the person (lower-cased) and the area's prefixes to the query", async () => {
    pages = [{ items: [], lastKey: undefined }];
    await service().list({ month: "2026-12", person: "  Ana@Example.com ", area: "staff" });

    expect(queries[0]).toMatchObject({ person: "ana@example.com", prefixes: ["staff_"] });
  });

  it("pages: fills 25 entries, then returns a cursor that resumes after the last one shown", async () => {
    const items = Array.from({ length: 30 }, (_, i) => audit(i));
    pages = [{ items, lastKey: { PK: "AUDIT#2026-12", SK: "after-30" } }];

    const first = await service().list({ month: "2026-12" });
    if (!first.success) throw new Error("expected success");
    expect(first.data.entries).toHaveLength(ACTIVITY_PAGE_SIZE);
    const key = decodeCursor(first.data.nextCursor ?? "", "2026-12");
    expect(key).toEqual({ PK: items[24].PK, SK: items[24].SK });

    pages = [{ items: [audit(99)], lastKey: undefined }];
    const second = await service().list({ month: "2026-12" }, first.data.nextCursor ?? undefined);
    expect(queries.at(-1)?.startKey).toEqual(key);
    if (second.success) expect(second.data.nextCursor).toBeNull();
  });

  it("keeps reading when a filter leaves a page short, and stops at the end of the month", async () => {
    pages = [
      { items: [audit(1)], lastKey: { PK: "AUDIT#2026-12", SK: "a" } },
      { items: [audit(2)], lastKey: undefined },
    ];
    const result = await service().list({ month: "2026-12", person: "x" });

    expect(queries).toHaveLength(2);
    if (result.success) expect(result.data.entries).toHaveLength(2);
  });

  it("answers with a friendly message when the read fails", async () => {
    repository.queryMonth.mockRejectedValueOnce(
      new Error("ResourceNotFoundException table peptologics-prod"),
    );
    const result = await service().list({ month: "2026-12" });
    expect(result).toMatchObject({ success: false });
    if (!result.success) expect(result.message).not.toMatch(/peptologics-prod|Exception/);
  });
});

describe("latest", () => {
  it("reads this month, then the month before when it has fewer than asked", async () => {
    pages = [
      { items: [audit(1), audit(2)], lastKey: undefined },
      { items: [audit(3), audit(4), audit(5)], lastKey: undefined },
    ];
    const entries = await service().latest(new Date("2026-12-02T12:00:00Z"), 5);

    expect(queries.map((q) => q.month)).toEqual(["2026-12", "2026-11"]);
    expect(entries).toHaveLength(5);
  });
});

describe("toEntry", () => {
  it("shows a staff role change as old → new, with the target as written", () => {
    const entry = toEntry(
      audit(1, {
        action: "staff_role_changed",
        target: "ed@example.com (sub-ed)",
        changes: { role: { from: "editor", to: "owner" } },
      }),
      new Map(),
    );

    expect(entry).toMatchObject({
      areaLabel: "Staff",
      actionLabel: "Changed the role of",
      subject: "ed@example.com (sub-ed)",
      detail: "Editor → Owner",
      href: null,
    });
  });

  it("links orders, content sections and lab reports where a page exists, and never otherwise", () => {
    const href = (action: string, target: string | null) =>
      toEntry(audit(1, { action, target }), new Map()).href;

    expect(href("order_status_changed", "PL-001032")).toBe("/admin/orders/PL-001032");
    expect(href("content_saved", "home/hero")).toBe("/admin/content/home/hero");
    expect(href("coa_report_updated", "prod-1#rep-1")).toBe("/admin/lab-reports/prod-1");
    expect(href("product_image_uploaded", "products/abc.webp")).toBeNull();
    expect(href("content_saved", "../../etc/passwd")).toBeNull();
    expect(href("order_viewed", "x/../y")).toBeNull();
    expect(href("sign_in", null)).toBeNull();
  });
});

describe("discounts in the log (D48)", () => {
  const discountEntry = (over: Record<string, unknown> = {}) =>
    audit(1, {
      action: "discount_turned_off",
      target: "11111111-1111-4111-8111-111111111111",
      changes: { turned_off: { from: false, to: true } },
      ...over,
    });

  it("shows the code, not the id, and keeps the id only as the link", () => {
    const entry = toEntry(
      discountEntry(),
      new Map(),
      new Map([["11111111-1111-4111-8111-111111111111", "RESEARCH2026"]]),
    );

    expect(entry).toMatchObject({
      actionLabel: "Turned off",
      subject: "RESEARCH2026",
      href: "/admin/discounts/11111111-1111-4111-8111-111111111111",
    });
  });

  it("falls back to the id when the discount is not known", () => {
    expect(toEntry(discountEntry(), new Map()).subject).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
  });

  it("reads the discount names for a page that shows a discount, and only then", async () => {
    const discountNames = vi.fn(
      async () => new Map([["11111111-1111-4111-8111-111111111111", "Launch sale"]]),
    );
    const withNames = (items: Item[]) => {
      pages = [{ items, lastKey: undefined }];
      return createActivityService({
        repository,
        productNames: async () => new Map(),
        discountNames,
      });
    };

    const shown = await withNames([discountEntry()]).list({ month: "2026-12" });
    expect(shown.success && shown.data.entries[0]?.subject).toBe("Launch sale");
    expect(discountNames).toHaveBeenCalledTimes(1);

    await withNames([audit(2)]).list({ month: "2026-12" });
    expect(discountNames).toHaveBeenCalledTimes(1);
  });

  it("keeps the id when the discount names cannot be read, instead of failing the page", async () => {
    pages = [{ items: [discountEntry()], lastKey: undefined }];
    const result = await createActivityService({
      repository,
      discountNames: async () => {
        throw new Error("down");
      },
    }).list({ month: "2026-12" });

    expect(result.success && result.data.entries[0]?.subject).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
  });

  it("names discounts in the home summary's last changes too", async () => {
    pages = [{ items: [discountEntry()], lastKey: undefined }];
    const entries = await createActivityService({
      repository,
      discountNames: async () => new Map([["11111111-1111-4111-8111-111111111111", "MO.BIOHACK"]]),
    }).latest(new Date("2026-12-02T12:00:00.000Z"), 5);

    expect(entries[0]).toMatchObject({ actionLabel: "Turned off", subject: "MO.BIOHACK" });
  });
});
