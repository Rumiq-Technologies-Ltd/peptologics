import { describe, expect, it } from "vitest";

import type { AdminOrderSummary } from "@/features/admin/orders/types";
import {
  DEFAULT_ORDER_FILTERS,
  buildOrdersHref,
  countByStatus,
  filterOrders,
  parseMonths,
  parseStatusFilter,
  periodPhrase,
  typedOrderNumber,
} from "@/features/admin/orders/utils/orderList";

function order(over: Partial<AdminOrderSummary>): AdminOrderSummary {
  return {
    id: "id",
    orderNumber: "PL-001001",
    createdAt: "2026-11-01T00:00:00.000Z",
    customerName: "Test Person",
    email: "test@example.com",
    itemCount: 1,
    totalCents: 5000,
    status: "new",
    deletedAt: null,
    emailProblem: false,
    ...over,
  };
}

const ORDERS = [
  order({ orderNumber: "PL-001001", customerName: "Ada Example", email: "ada@example.com" }),
  order({ orderNumber: "PL-001002", customerName: "Grace Example", status: "contacted" }),
  order({
    orderNumber: "PL-001003",
    customerName: "Hidden Spam",
    deletedAt: "2026-11-02T00:00:00Z",
  }),
];

describe("filterOrders", () => {
  it("hides test and spam orders by default and shows them on request", () => {
    expect(filterOrders(ORDERS, DEFAULT_ORDER_FILTERS)).toHaveLength(2);
    expect(filterOrders(ORDERS, { ...DEFAULT_ORDER_FILTERS, showHidden: true })).toHaveLength(3);
  });

  it("filters by status", () => {
    const result = filterOrders(ORDERS, { ...DEFAULT_ORDER_FILTERS, status: "contacted" });
    expect(result.map((o) => o.orderNumber)).toEqual(["PL-001002"]);
  });

  it("searches order number, name and email, ignoring case", () => {
    const search = (text: string) =>
      filterOrders(ORDERS, { ...DEFAULT_ORDER_FILTERS, search: text }).map((o) => o.orderNumber);

    expect(search("pl-001002")).toEqual(["PL-001002"]);
    expect(search("GRACE")).toEqual(["PL-001002"]);
    expect(search("ada@")).toEqual(["PL-001001"]);
    expect(search("nobody")).toEqual([]);
  });
});

describe("parseStatusFilter and typedOrderNumber", () => {
  it("accepts only the five statuses", () => {
    expect(parseStatusFilter("new")).toBe("new");
    expect(parseStatusFilter("bogus")).toBe("all");
    expect(parseStatusFilter(undefined)).toBe("all");
  });

  it("recognises a whole order number", () => {
    expect(typedOrderNumber(" pl-001032 ")).toBe("PL-001032");
    expect(typedOrderNumber("PL-12")).toBeNull();
    expect(typedOrderNumber("Ada")).toBeNull();
  });
});

describe("orders address", () => {
  it("rounds months up to a period the selector offers", () => {
    expect(parseMonths(undefined)).toBe(1);
    expect(parseMonths("abc")).toBe(1);
    expect(parseMonths("2")).toBe(3);
    expect(parseMonths("7")).toBe(12);
    expect(parseMonths("999")).toBe(60);
  });

  it("leaves defaults out of the address and keeps the rest", () => {
    expect(buildOrdersHref({ ...DEFAULT_ORDER_FILTERS, months: 1 })).toBe("/admin/orders");
    expect(buildOrdersHref({ status: "new", search: " ada ", showHidden: true, months: 6 })).toBe(
      "/admin/orders?status=new&q=ada&months=6&hidden=1",
    );
  });

  it("counts statuses among the orders that pass search and the hidden switch", () => {
    const counts = countByStatus(ORDERS, { search: "", showHidden: false });
    expect(counts).toMatchObject({ all: 2, new: 1, contacted: 1, completed: 0 });
    expect(countByStatus(ORDERS, { search: "", showHidden: true }).all).toBe(3);
    expect(countByStatus(ORDERS, { search: "grace", showHidden: false }).all).toBe(1);
  });

  it("words the period", () => {
    expect(periodPhrase(1)).toBe("this month");
    expect(periodPhrase(3)).toBe("the last 3 months");
    expect(periodPhrase(60)).toBe("the last 5 years");
  });
});
