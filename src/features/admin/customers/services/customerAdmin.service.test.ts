import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/admin/services/audit.repository.dynamodb", () => ({ putAuditEntry: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import {
  CustomerWriteConflict,
  type CustomerAdminRepository,
  type CustomerWriteStep,
} from "@/features/admin/customers/services/customerAdmin.repository";
import { createCustomerAdminService } from "@/features/admin/customers/services/customerAdmin.service";
import { DEFAULT_CUSTOMER_QUERY } from "@/features/admin/customers/utils/customerList";
import {
  buildCustomerItem,
  buildCustomerOrderLinkItem,
  buildOrderItems,
  type Item,
} from "@/lib/dynamodb/entities";

const OWNER = { email: "owner@example.com", role: "owner" as const, requestId: "req-1" };
const EDITOR = { email: "editor@example.com", role: "editor" as const, requestId: "req-2" };
const NOW = new Date("2026-12-02T10:00:00.000Z");
const CUSTOMER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ORDER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORDER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SECRET_NAME = "Zed Madeup";
const SECRET_EMAIL = "zed@example.com";
const SECRET_PHONE = "5559876543";
const SECRET_NOTE = "wants the blue one, call Zed";
const SECRET_TAG = "zeds friend";

function customerItem(over: Partial<Parameters<typeof buildCustomerItem>[0]> = {}): Item {
  return buildCustomerItem({
    id: CUSTOMER,
    name: SECRET_NAME,
    email: SECRET_EMAIL,
    phone: SECRET_PHONE,
    address: "9 Fictional Way",
    city: "Nowhere",
    state: "TX",
    zip_code: "00000",
    country: "US",
    first_inquiry_at: "2026-11-01T00:00:00.000Z",
    last_inquiry_at: "2026-11-20T00:00:00.000Z",
    inquiry_count: 2,
    inquired_cents: 15000,
    completed_count: 1,
    completed_cents: 9000,
    created_at: "2026-11-01T00:00:00.000Z",
    updated_at: "2026-11-20T00:00:00.000Z",
    ...over,
  });
}

function orderSet(orderId: string, number: string, createdAt: string, over: Item = {}): Item[] {
  const [order] = buildOrderItems({
    id: orderId,
    order_number: number,
    idempotency_key: `k-${orderId}`,
    customer_name: SECRET_NAME,
    email: SECRET_EMAIL,
    phone: SECRET_PHONE,
    address: "9 Fictional Way",
    apartment: "Apt 2",
    city: "Nowhere",
    state: "TX",
    zip_code: "00000",
    country: "US",
    notes: "the customer's own note",
    subtotal_cents: 9000,
    currency: "USD",
    item_count: 1,
    status: "completed",
    discount_cents: 0,
    total_cents: 9000,
    customer_id: CUSTOMER,
    created_at: createdAt,
    updated_at: createdAt,
  }) as [Item];

  return [
    { ...order, ...over },
    {
      PK: `ORDER#${orderId}`,
      SK: "NOTIF#email",
      entity: "notification",
      status: "failed",
      error_message: `rejected ${SECRET_EMAIL}`,
    },
    { PK: `ORDER#${orderId}`, SK: "NOTIF#customer_email", entity: "notification", status: "sent" },
    { PK: `ORDER#${orderId}`, SK: "ITEM#p1", entity: "order_item", subtotal_cents: 9000 },
  ];
}

function linkFor(orderId: string, number: string, createdAt: string, over: Item = {}): Item {
  return {
    ...buildCustomerOrderLinkItem({
      customer_id: CUSTOMER,
      order_id: orderId,
      order_number: number,
      created_at: createdAt,
      status: "completed",
      total_cents: 9000,
      hidden: false,
    }),
    ...over,
  };
}

class FakeRepository implements CustomerAdminRepository {
  customers: Item[] = [];
  items = new Map<string, Item>();
  commits: CustomerWriteStep[][] = [];
  failNextWith: Error | null = null;

  put(item: Item): void {
    this.items.set(`${item.PK}|${item.SK}`, item);
  }

  async listCustomers(): Promise<Item[]> {
    return this.customers;
  }

  async getPartition(customerId: string): Promise<Item[]> {
    return [...this.items.values()]
      .filter((item) => item.PK === `CUSTOMER#${customerId}`)
      .sort((a, b) => String(a.SK).localeCompare(String(b.SK)));
  }

  async getOrderPartition(orderId: string): Promise<Item[]> {
    return [...this.items.values()].filter((item) => item.PK === `ORDER#${orderId}`);
  }

  async getOrderItem(orderId: string): Promise<Item | null> {
    return this.items.get(`ORDER#${orderId}|META`) ?? null;
  }

  async commit(steps: readonly CustomerWriteStep[]): Promise<void> {
    if (this.failNextWith) {
      const error = this.failNextWith;
      this.failNextWith = null;
      throw error;
    }
    this.commits.push([...steps]);
  }

  audits(): Item[] {
    return this.commits.flat().flatMap((step) => (step.kind === "put" ? [step.item] : []));
  }
}

function setup() {
  const repository = new FakeRepository();
  repository.put(customerItem());
  for (const [id, number, at] of [
    [ORDER_A, "PL-001001", "2026-11-01T00:00:00.000Z"],
    [ORDER_B, "PL-001002", "2026-11-20T00:00:00.000Z"],
  ] as const) {
    repository.put(linkFor(id, number, at));
    for (const item of orderSet(id, number, at)) repository.put(item);
  }

  let counter = 0;
  const service = createCustomerAdminService({
    repository,
    keyOf: (email) => `key:${email.toLowerCase()}`,
    now: () => NOW,
    newId: () => `audit-${(counter += 1)}`,
  });
  return { repository, service };
}

describe("list and detail", () => {
  it("filters the one list read, and reports every tag", async () => {
    const { repository, service } = setup();
    repository.customers = [
      customerItem({ tags: ["wholesale"] }),
      customerItem({ id: "x", tags: [] }),
    ];

    const { customers, tags } = await service.list({ ...DEFAULT_CUSTOMER_QUERY, tag: "wholesale" });

    expect(customers.map((c) => c.id)).toEqual([CUSTOMER]);
    expect(tags).toEqual(["wholesale"]);
  });

  it("returns the customer and every order, newest first, with no personal data on the links", async () => {
    const { service } = setup();

    const detail = await service.getDetail(CUSTOMER);

    expect(detail?.customer.name).toBe(SECRET_NAME);
    expect(detail?.orders.map((o) => o.orderNumber)).toEqual(["PL-001002", "PL-001001"]);
    expect(await service.getDetail("missing")).toBeNull();
  });

  it("counts customers with a visible inquiry and how many started this month", async () => {
    const { repository, service } = setup();
    repository.customers = [
      customerItem({ first_inquiry_at: "2026-12-01T00:00:00.000Z" }),
      customerItem({ id: "b", first_inquiry_at: "2026-11-01T00:00:00.000Z" }),
      customerItem({ id: "c", inquiry_count: 0, first_inquiry_at: "2026-12-01T00:00:00.000Z" }),
    ];

    expect(await service.summarize()).toEqual({ total: 2, newThisMonth: 1 });
  });
});

describe("notes and tags", () => {
  it("saves a note with the lock, a new version and an audit line that holds no text", async () => {
    const { repository, service } = setup();

    const result = await service.saveNotes(CUSTOMER, SECRET_NOTE, 0, EDITOR);

    expect(result.success && result.data.notes).toBe(SECRET_NOTE);
    expect(result.success && result.data.version).toBe(1);
    const [update, audit] = repository.commits[0] ?? [];
    expect(update).toMatchObject({
      kind: "update",
      key: { PK: `CUSTOMER#${CUSTOMER}`, SK: "META" },
    });
    expect(audit).toMatchObject({
      kind: "put",
      item: { action: "customer_notes_updated", target: CUSTOMER },
    });
  });

  it("clears the note when it is saved empty", async () => {
    const { repository, service } = setup();

    const result = await service.saveNotes(CUSTOMER, "   ", 0, EDITOR);

    expect(result.success && result.data.notes).toBeNull();
    const update = repository.commits[0]?.[0];
    expect(update?.kind === "update" && update.update).toContain("REMOVE #r");
  });

  it("refuses a note over 2000 characters without writing", async () => {
    const { repository, service } = setup();

    const result = await service.saveNotes(CUSTOMER, "a".repeat(2001), 0, EDITOR);

    expect(result).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    expect(repository.commits).toHaveLength(0);
  });

  it("saves cleaned tags and refuses more than 10 or a tag over 30 characters", async () => {
    const { repository, service } = setup();

    const saved = await service.saveTags(CUSTOMER, [" Repeat ", "VIP"], 0, EDITOR);
    expect(saved.success && saved.data.tags).toEqual(["repeat", "vip"]);

    const tooMany = await service.saveTags(
      CUSTOMER,
      Array.from({ length: 11 }, (_, i) => `t${i}`),
      1,
      EDITOR,
    );
    const tooLong = await service.saveTags(CUSTOMER, ["a".repeat(31)], 1, EDITOR);
    expect(tooMany.success).toBe(false);
    expect(tooLong.success).toBe(false);
    expect(repository.commits).toHaveLength(1);
  });

  it("refuses a stale version, and a lost race inside the transaction", async () => {
    const { repository, service } = setup();

    expect(await service.saveNotes(CUSTOMER, "x", 5, EDITOR)).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });

    repository.failNextWith = new CustomerWriteConflict("version");
    expect(await service.saveTags(CUSTOMER, ["a"], 0, EDITOR)).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });
  });

  it("answers not found for an unknown customer", async () => {
    const { service } = setup();

    expect(await service.saveNotes("nope", "x", 0, EDITOR)).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("export", () => {
  it("returns the filtered CSV and audits only the count", async () => {
    const { repository, service } = setup();
    repository.customers = [customerItem(), customerItem({ id: "b", name: "Other Person" })];

    const result = await service.exportCsv({ ...DEFAULT_CUSTOMER_QUERY, search: "other" }, OWNER);

    expect(result.success && result.data.count).toBe(1);
    expect(result.success && result.data.csv).toContain("Other Person");
    expect(result.success && result.data.csv).not.toContain(SECRET_NAME);
    expect(repository.audits()[0]).toMatchObject({
      action: "customers_exported",
      changes: { customers: { from: null, to: 1 } },
    });
  });

  it("gives no file when the audit entry cannot be written", async () => {
    const { repository, service } = setup();
    repository.customers = [customerItem()];
    repository.failNextWith = new Error("down");

    const result = await service.exportCsv(DEFAULT_CUSTOMER_QUERY, OWNER);

    expect(result.success).toBe(false);
  });
});

describe("recalculate", () => {
  it("rebuilds the counters, dates and sort key from the orders themselves", async () => {
    const { repository, service } = setup();
    // The link and the order disagree: the order says hidden, the link says visible.
    repository.put(
      orderSet(ORDER_B, "PL-001002", "2026-11-20T00:00:00.000Z", {
        deleted_at: "2026-11-21T00:00:00.000Z",
      })[0] as Item,
    );

    const result = await service.recalculate(CUSTOMER, OWNER);

    expect(result.success).toBe(true);
    const [linkFix, counters] = repository.commits.flat().filter((step) => step.kind === "update");
    expect(linkFix).toMatchObject({ values: { ":h": true } });
    expect(counters).toMatchObject({
      key: { PK: `CUSTOMER#${CUSTOMER}`, SK: "META" },
      values: { ":ic": 1, ":iq": 9000, ":cc": 1, ":cq": 9000 },
    });
  });
});

/** Erase (D49): irreversible; the order numbers, lines and totals stay. */
describe("erase", () => {
  it("deletes the lookup guard FIRST, so a later inquiry from this email is a new customer", async () => {
    const { repository, service } = setup();

    await service.erase(CUSTOMER, OWNER);

    expect(repository.commits[0]).toEqual([
      { kind: "delete", key: { PK: `CUSTOMERKEY#key:${SECRET_EMAIL}`, SK: "GUARD" } },
    ]);
  });

  it("replaces every personal field on every order and unlinks it, keeping totals and lines", async () => {
    const { repository, service } = setup();

    const result = await service.erase(CUSTOMER, OWNER);

    expect(result).toEqual({ success: true, data: { orders: 2 } });
    const updates = repository.commits
      .flat()
      .filter((step) => step.kind === "update" && step.key.SK === "META");
    expect(updates).toHaveLength(2);

    for (const step of updates) {
      if (step.kind !== "update") continue;
      const replaced = Object.values(step.names ?? {});
      expect(replaced).toEqual(
        expect.arrayContaining([
          "customer_name",
          "email",
          "phone",
          "address",
          "apartment",
          "city",
          "state",
          "zip_code",
          "country",
          "notes",
          "erased_at",
        ]),
      );
      expect(step.update).toMatch(/REMOVE #cid/);
      // Totals, lines and numbers are never in the update.
      expect(replaced).not.toContain("total_cents");
      expect(replaced).not.toContain("subtotal_cents");
      expect(replaced).not.toContain("order_number");
      expect(Object.values(step.values ?? {})).toContain("[erased]");
    }

    const deletedLinks = repository.commits
      .flat()
      .filter((step) => step.kind === "delete" && step.key.SK.startsWith("ORDER#"));
    expect(deletedLinks).toHaveLength(2);
  });

  it("clears the provider's error text on the notifications, which can hold the address", async () => {
    const { repository, service } = setup();

    await service.erase(CUSTOMER, OWNER);

    const clears = repository.commits
      .flat()
      .filter((step) => step.kind === "update" && step.key.SK.startsWith("NOTIF#"));
    // Only the failed one carries error text.
    expect(clears).toHaveLength(2);
    expect(clears.every((step) => step.kind === "update" && step.update === "REMOVE #err")).toBe(
      true,
    );
  });

  it("ends by deleting the customer and writing one audit entry with the id and a count only", async () => {
    const { repository, service } = setup();

    await service.erase(CUSTOMER, OWNER);

    const last = repository.commits.at(-1);
    expect(last?.[0]).toEqual({ kind: "delete", key: { PK: `CUSTOMER#${CUSTOMER}`, SK: "META" } });
    expect(last?.[1]).toMatchObject({
      kind: "put",
      item: {
        action: "customer_erased",
        target: CUSTOMER,
        changes: { orders: { from: null, to: 2 } },
      },
    });
  });

  it("can be run again after a failure: orders already erased are skipped", async () => {
    const { repository, service } = setup();
    // The first order was erased on an earlier run: its customer_id is gone.
    const erased = repository.items.get(`ORDER#${ORDER_A}|META`) as Item;
    repository.put({ ...erased, customer_id: undefined });

    const result = await service.erase(CUSTOMER, OWNER);

    expect(result).toEqual({ success: true, data: { orders: 1 } });
  });

  it("stops and says so when a step fails, leaving the customer in place for a retry", async () => {
    const { repository, service } = setup();
    // The guard delete is fine; the order transaction fails.
    const original = repository.commit.bind(repository);
    let calls = 0;
    repository.commit = async (steps) => {
      calls += 1;
      if (calls === 2) throw new Error("boom");
      await original(steps);
    };

    const result = await service.erase(CUSTOMER, OWNER);

    expect(result).toMatchObject({ success: false, code: "PERSISTENCE_FAILED" });
    expect(repository.audits().some((item) => item.action === "customer_erased")).toBe(false);
  });

  it("answers not found for an unknown customer, writing nothing", async () => {
    const { repository, service } = setup();

    expect(await service.erase("nope", OWNER)).toMatchObject({ success: false, code: "NOT_FOUND" });
    expect(repository.commits).toHaveLength(0);
  });
});

describe("nothing personal in the audit log (D49)", () => {
  it("holds ids and counts only, across every customer action", async () => {
    const { repository, service } = setup();
    repository.customers = [customerItem()];

    await service.saveNotes(CUSTOMER, SECRET_NOTE, 0, EDITOR);
    // The fake does not apply writes, so the stored version stays 0.
    await service.saveTags(CUSTOMER, [SECRET_TAG], 0, EDITOR);
    await service.exportCsv({ ...DEFAULT_CUSTOMER_QUERY, search: SECRET_NAME }, OWNER);
    await service.recalculate(CUSTOMER, OWNER);
    await service.erase(CUSTOMER, OWNER);

    const audits = JSON.stringify(repository.audits());
    for (const secret of [SECRET_NAME, SECRET_EMAIL, SECRET_PHONE, SECRET_NOTE, SECRET_TAG]) {
      expect(audits).not.toContain(secret);
    }
    expect(repository.audits().map((item) => item.action)).toEqual([
      "customer_notes_updated",
      "customer_tags_updated",
      "customers_exported",
      "customer_totals_recalculated",
      "customer_erased",
    ]);
  });
});
