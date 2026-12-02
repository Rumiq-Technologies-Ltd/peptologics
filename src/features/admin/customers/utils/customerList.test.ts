import { describe, expect, it } from "vitest";

import type { AdminCustomerSummary } from "@/features/admin/customers/types";
import {
  applyCustomerQuery,
  customerQueryString,
  DEFAULT_CUSTOMER_QUERY,
  parseCustomerQuery,
  tagsInUse,
} from "@/features/admin/customers/utils/customerList";

function customer(over: Partial<AdminCustomerSummary>): AdminCustomerSummary {
  return {
    id: "id",
    name: "Ada Example",
    email: "ada@example.com",
    phone: "5550000000",
    city: "Austin",
    state: "TX",
    country: "US",
    firstInquiryAt: "2026-11-01T00:00:00.000Z",
    lastInquiryAt: "2026-11-01T00:00:00.000Z",
    inquiryCount: 1,
    inquiredCents: 1000,
    completedCount: 0,
    completedCents: 0,
    tags: [],
    ...over,
  };
}

const ADA = customer({ id: "a", name: "Ada Example", lastInquiryAt: "2026-11-05T00:00:00.000Z" });
const BEN = customer({
  id: "b",
  name: "Ben Sample",
  email: "ben@example.org",
  lastInquiryAt: "2026-11-20T00:00:00.000Z",
  inquiryCount: 5,
  inquiredCents: 500,
  completedCents: 900,
  tags: ["wholesale"],
});
const CAL = customer({
  id: "c",
  name: "Cal Test",
  email: "cal@example.com",
  lastInquiryAt: "2026-11-10T00:00:00.000Z",
  inquiryCount: 0,
  inquiredCents: 0,
});

const ALL = [ADA, BEN, CAL];

function ids(list: AdminCustomerSummary[]): string[] {
  return list.map((c) => c.id);
}

describe("applyCustomerQuery", () => {
  it("sorts by last inquiry, newest first, by default", () => {
    expect(ids(applyCustomerQuery(ALL, DEFAULT_CUSTOMER_QUERY))).toEqual(["b", "a"]);
  });

  it("leaves out customers with only hidden orders unless asked", () => {
    expect(ids(applyCustomerQuery(ALL, DEFAULT_CUSTOMER_QUERY))).not.toContain("c");
    expect(
      ids(applyCustomerQuery(ALL, { ...DEFAULT_CUSTOMER_QUERY, includeHiddenOnly: true })),
    ).toContain("c");
  });

  it.each([
    ["inquiries", ["b", "a"]],
    ["inquired", ["a", "b"]],
    ["completed", ["b", "a"]],
  ] as const)("sorts by %s, largest first", (sort, expected) => {
    expect(ids(applyCustomerQuery(ALL, { ...DEFAULT_CUSTOMER_QUERY, sort }))).toEqual(expected);
  });

  it("searches by name or email, ignoring case", () => {
    expect(ids(applyCustomerQuery(ALL, { ...DEFAULT_CUSTOMER_QUERY, search: "SAMPLE" }))).toEqual([
      "b",
    ]);
    expect(ids(applyCustomerQuery(ALL, { ...DEFAULT_CUSTOMER_QUERY, search: "ada@" }))).toEqual([
      "a",
    ]);
  });

  it("filters by tag", () => {
    expect(ids(applyCustomerQuery(ALL, { ...DEFAULT_CUSTOMER_QUERY, tag: "wholesale" }))).toEqual([
      "b",
    ]);
    expect(applyCustomerQuery(ALL, { ...DEFAULT_CUSTOMER_QUERY, tag: "vip" })).toEqual([]);
  });
});

describe("tagsInUse", () => {
  it("lists each tag once, sorted", () => {
    expect(tagsInUse([customer({ tags: ["b", "a"] }), customer({ tags: ["a"] })])).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("parseCustomerQuery", () => {
  it("reads the address bar and falls back to the default for anything unknown", () => {
    expect(parseCustomerQuery({ q: " ada ", sort: "inquiries", tag: "VIP", hidden: "1" })).toEqual({
      search: "ada",
      sort: "inquiries",
      tag: "vip",
      includeHiddenOnly: true,
    });
    expect(parseCustomerQuery({ sort: "nonsense", hidden: "yes" })).toEqual(DEFAULT_CUSTOMER_QUERY);
  });

  it("round-trips through the query string, leaving defaults out", () => {
    const query = { search: "a b", sort: "completed" as const, tag: "x", includeHiddenOnly: true };
    const params = Object.fromEntries(new URLSearchParams(customerQueryString(query)));

    expect(parseCustomerQuery(params)).toEqual(query);
    expect(customerQueryString(DEFAULT_CUSTOMER_QUERY)).toBe("");
  });
});
