import { describe, expect, it } from "vitest";

import { emptyDiscountValues } from "./discountForm";
import {
  describeDatesInput,
  describeDiscountSummary,
  describeLimitsInput,
  describeMinimumInput,
} from "./discountSummary";

const NOW = new Date(2026, 11, 10, 12, 0);

function values(over: Record<string, unknown> = {}) {
  return { ...emptyDiscountValues(NOW), code: "RESEARCH2026", value: 10, ...over } as never;
}

describe("describeDiscountSummary", () => {
  it("says what it is, how it is used and that it has no end", () => {
    expect(describeDiscountSummary(values(), NOW)).toBe(
      "10% off the whole order · code RESEARCH2026 · no end date",
    );
  });

  it("says a value is missing, and a code is missing, rather than guessing", () => {
    expect(describeDiscountSummary(values({ value: Number.NaN, code: "" }), NOW)).toBe(
      "Value not set the whole order · code not set · no end date",
    );
  });

  it("describes a fixed amount off chosen products, with a minimum, a limit and dates", () => {
    const summary = describeDiscountSummary(
      values({
        method: "automatic",
        kind: "products",
        valueType: "fixed",
        value: 20,
        targets: [
          { productName: "PL3", productId: "a", strengthMg: 10 },
          { productName: "KPV", productId: null, strengthMg: null },
        ],
        minimum: "spend",
        minSpend: 200,
        maxUses: 50,
        oncePerCustomer: true,
        startsAt: "2026-12-20T09:00",
        endsAt: "2026-12-31T23:00",
      }),
      NOW,
    );
    expect(summary).toBe(
      "$20.00 off PL3 10 mg and 1 more · automatic · $200.00 minimum spend · 50 uses at most · one per customer · Starts 20 Dec · ends 31 Dec",
    );
  });
});

describe("closed-section summaries", () => {
  it("minimum", () => {
    expect(describeMinimumInput(values())).toBe("No minimum");
    expect(describeMinimumInput(values({ minimum: "items", minItems: 3 }))).toBe("3+ items");
  });

  it("limits", () => {
    expect(describeLimitsInput(values())).toBe("No limit");
    expect(describeLimitsInput(values({ maxUses: 5, oncePerCustomer: true }))).toBe(
      "Up to 5 uses · one per customer",
    );
  });

  it("dates", () => {
    expect(describeDatesInput(values(), NOW)).toBe("Starts now · no end date");
    expect(describeDatesInput(values({ endsAt: "2026-12-31T00:00" }), NOW)).toBe(
      "Starts now · ends 31 Dec",
    );
  });
});
