import { describe, expect, it } from "vitest";

import type { AdminDiscount } from "@/features/admin/discounts/types";

import {
  buildDiscountsHref,
  countByDiscountStatus,
  parseDiscountMethod,
  parseDiscountStatus,
} from "./discountList";

const withStatus = (status: AdminDiscount["status"]) => ({ status }) as AdminDiscount;

describe("discount list address", () => {
  it("reads a known status and method, and ignores anything else", () => {
    expect(parseDiscountStatus("used_up")).toBe("used_up");
    expect(parseDiscountStatus("bogus")).toBe("all");
    expect(parseDiscountStatus(undefined)).toBe("all");
    expect(parseDiscountMethod("automatic")).toBe("automatic");
    expect(parseDiscountMethod("x")).toBe("all");
  });

  it("builds the bare path for no filters, and only the filters that are set", () => {
    expect(buildDiscountsHref({ status: "all", method: "all", search: "" })).toBe(
      "/admin/discounts",
    );
    expect(buildDiscountsHref({ status: "active", method: "code", search: " lab " })).toBe(
      "/admin/discounts?status=active&method=code&q=lab",
    );
  });

  it("counts discounts per status", () => {
    const counts = countByDiscountStatus([
      withStatus("active"),
      withStatus("active"),
      withStatus("expired"),
    ]);
    expect(counts).toMatchObject({ all: 3, active: 2, expired: 1, scheduled: 0, turned_off: 0 });
  });
});
