import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import type { AdminCustomerSummary } from "@/features/admin/customers/types";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import type { CoaReportMatch } from "@/features/admin/lab-reports/types";
import { logger } from "@/lib/logger";

import {
  allowedGroups,
  createSearchService,
  RESULTS_PER_GROUP,
  type SearchDeps,
} from "./search.service";

const PRODUCTS = [
  { id: "p1", name: "PL3", slug: "pl3-30mg", strength: 30, strengthUnit: "mg", status: "active" },
  { id: "p2", name: "PL3", slug: "pl3-10mg", strength: 10, strengthUnit: "mg", status: "archived" },
  { id: "p3", name: "KPV", slug: "kpv-10mg", strength: 10, strengthUnit: "mg", status: "active" },
];

const CUSTOMER = {
  id: "c1",
  name: "Ada Example",
  email: "ada@example.com",
  phone: "5551234567",
} as AdminCustomerSummary;

const DISCOUNT = {
  id: "d1",
  method: "code",
  code: "RESEARCH2026",
  codeDisplay: null,
  label: "15% off your order",
} as AdminDiscount;

const REPORT = {
  report: { id: "r1", productId: "p1", reportCode: "COA9401", lot: "L1", role: "current" },
  product: {
    id: "p1",
    name: "PL3",
    slug: "pl3-30mg",
    status: "active",
    strength: 30,
    strengthUnit: "mg",
  },
  labName: "Bioviridian",
} as unknown as CoaReportMatch;

let deps: { [K in keyof SearchDeps]: ReturnType<typeof vi.fn> };

function service() {
  return createSearchService(deps as unknown as SearchDeps);
}

beforeEach(() => {
  vi.clearAllMocks();
  deps = {
    products: vi.fn(async () => PRODUCTS),
    customers: vi.fn(async () => ({ customers: [CUSTOMER] })),
    reports: vi.fn(async () => [REPORT]),
    discounts: vi.fn(async () => [DISCOUNT]),
  };
});

describe("which groups a role may search", () => {
  it("lets an Editor search orders, products, customers and content only", () => {
    expect(allowedGroups("editor")).toEqual(["orders", "products", "customers", "content"]);
  });

  it("adds lab reports and discounts for the Owner", () => {
    expect(allowedGroups("owner")).toEqual([
      "orders",
      "products",
      "customers",
      "content",
      "lab-reports",
      "discounts",
    ]);
  });
});

describe("an Editor's search", () => {
  it("never runs the lab-report or discount reads, whatever is typed", async () => {
    const outcome = await service().search("editor", "research COA9401 bioviridian");

    expect(deps.reports).not.toHaveBeenCalled();
    expect(deps.discounts).not.toHaveBeenCalled();
    expect(outcome.success && outcome.groups.map((g) => g.type)).not.toContain("lab-reports");
    expect(outcome.success && outcome.groups.map((g) => g.type)).not.toContain("discounts");
  });

  it("does not find legal pages or compliance notices", async () => {
    const outcome = await service().search("editor", "compliance");
    expect(outcome.success && outcome.groups.some((g) => g.type === "content")).toBe(false);

    const legal = await service().search("editor", "privacy");
    expect(legal.success && legal.groups.some((g) => g.type === "content")).toBe(false);
  });

  it("still finds marketing content, products and customers", async () => {
    const content = await service().search("editor", "footer");
    expect(
      content.success && content.groups.find((g) => g.type === "content")?.results[0],
    ).toMatchObject({
      title: "Site-wide › Footer text",
      href: "/admin/content/site/footer",
    });
    const products = await service().search("editor", "kpv");
    expect(
      products.success && products.groups.find((g) => g.type === "products")?.results,
    ).toHaveLength(1);
    expect(deps.customers).toHaveBeenCalledTimes(2);
  });
});

describe("an Owner's search", () => {
  it("also searches lab reports and discounts, and finds legal pages", async () => {
    const reports = await service().search("owner", "COA9401");
    expect(deps.reports).toHaveBeenCalledWith("COA9401");
    expect(
      reports.success && reports.groups.find((g) => g.type === "lab-reports")?.results[0],
    ).toEqual({
      id: "r1",
      title: "Bioviridian COA9401",
      subtitle: "PL3 30 mg · lot L1",
      href: "/admin/lab-reports/p1",
    });

    const discounts = await service().search("owner", "research");
    expect(
      discounts.success && discounts.groups.find((g) => g.type === "discounts")?.results[0],
    ).toMatchObject({
      title: "RESEARCH2026",
      href: "/admin/discounts/d1",
    });

    const legal = await service().search("owner", "compliance");
    expect(legal.success && legal.groups.find((g) => g.type === "content")?.results[0]?.href).toBe(
      "/admin/content/compliance/notices",
    );
  });
});

describe("results", () => {
  it("names two products with the same name by their strength, and marks an archived one", async () => {
    const outcome = await service().search("editor", "pl3");
    const products = outcome.success
      ? outcome.groups.find((g) => g.type === "products")
      : undefined;

    expect(products?.results.map((r) => [r.title, r.subtitle])).toEqual([
      ["PL3 30 mg", "pl3-30mg"],
      ["PL3 10 mg", "Archived"],
    ]);
    expect(products?.results[0]?.href).toBe("/admin/products/p1");
  });

  it("shows a customer's name and email and nothing more, by id in the address", async () => {
    const outcome = await service().search("editor", "ada");
    const customers = outcome.success
      ? outcome.groups.find((g) => g.type === "customers")
      : undefined;

    expect(customers?.results).toEqual([
      { id: "c1", title: "Ada Example", subtitle: "ada@example.com", href: "/admin/customers/c1" },
    ]);
    expect(JSON.stringify(customers)).not.toContain("5551234567");
    expect(deps.customers).toHaveBeenCalledWith({
      search: "ada",
      sort: "last",
      tag: "",
      includeHiddenOnly: false,
    });
  });

  it("opens an exact order number with no extra read, in any case", async () => {
    const outcome = await service().search("editor", "pl-001032");
    const orders = outcome.success ? outcome.groups.find((g) => g.type === "orders") : undefined;

    expect(orders?.results[0]).toMatchObject({
      title: "Order PL-001032",
      href: "/admin/orders/PL-001032",
    });

    const partial = await service().search("editor", "PL-0010");
    expect(partial.success && partial.groups.some((g) => g.type === "orders")).toBe(true);
    const text = await service().search("editor", "PL-");
    expect(text.success && text.groups.some((g) => g.type === "orders")).toBe(false);
  });

  it("shows at most five results in a group", async () => {
    deps.products.mockResolvedValue(
      Array.from({ length: 9 }, (_, i) => ({
        id: `p${i}`,
        name: "Sample",
        slug: `sample-${i}`,
        strength: i + 1,
        strengthUnit: "mg",
        status: "active",
      })),
    );
    const outcome = await service().search("editor", "sample");
    expect(
      outcome.success && outcome.groups.find((g) => g.type === "products")?.results,
    ).toHaveLength(RESULTS_PER_GROUP);
  });

  it("leaves out a group with nothing in it", async () => {
    deps.customers.mockResolvedValue({ customers: [] });
    const outcome = await service().search("editor", "zzzz");
    expect(outcome).toEqual({ success: true, groups: [], partial: false });
  });
});

describe("a read that fails", () => {
  it("drops only that group, says the result is partial, and logs the group name and nothing typed", async () => {
    deps.customers.mockRejectedValue(new Error("down: ada@example.com"));

    const outcome = await service().search("editor", "pl3");

    expect(outcome.success && outcome.partial).toBe(true);
    expect(outcome.success && outcome.groups.map((g) => g.type)).toContain("products");
    expect(outcome.success && outcome.groups.map((g) => g.type)).not.toContain("customers");
    expect(logger.warn).toHaveBeenCalledWith("admin_search_group_failed", { group: "customers" });
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toMatch(/ada@|pl3/i);
  });
});
