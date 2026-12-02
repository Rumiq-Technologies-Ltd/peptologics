import { describe, expect, it } from "vitest";

import type { Discount, DiscountLine, PublicAutomaticDiscount } from "@/features/discounts/types";
import { toDiscount } from "@/features/discounts/services/discount.mapper";
import {
  allocateAcrossLines,
  badgeText,
  discountStatus,
  evaluateDiscount,
  findUnmatchedTargets,
  targetWarnings,
  minimumMessage,
  pickAnnouncement,
  pickBestApplication,
  productBadge,
} from "@/features/discounts/utils/evaluate";
import { normalizeCouponCode } from "@/features/discounts/utils/code";
import { FIXED_NOW, makeDiscountItem } from "@/features/discounts/services/discount.fixtures";
import type { DiscountSource } from "@/lib/dynamodb/entities";

const money = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

function discount(overrides: Partial<DiscountSource> = {}): Discount {
  return toDiscount(makeDiscountItem(overrides));
}

function line(
  productId: string,
  name: string,
  strengthMg: number,
  unitPriceCents: number,
  quantity: number,
): DiscountLine {
  return {
    productId,
    productName: name,
    strengthMg,
    quantity,
    unitPriceCents,
    subtotalCents: unitPriceCents * quantity,
  };
}

const PL3_10 = line("p1", "PL3", 10, 6000, 2); // $120
const BPC_5 = line("p2", "BPC-157", 5, 3000, 1); // $30
const BPC_10 = line("p3", "BPC-157", 10, 5000, 1); // $50

function amount(d: Discount, lines: DiscountLine[], now = FIXED_NOW): number {
  const result = evaluateDiscount(d, lines, now);
  return result.ok ? result.application.amountCents : 0;
}

describe("order discounts", () => {
  it("takes a percentage off the subtotal, rounded to whole cents", () => {
    // 15% of $50.01 is 750.15 cents: rounds to 750.
    expect(amount(discount({ value: 15 }), [line("p", "X", 1, 5001, 1)])).toBe(750);
  });

  it("takes a fixed amount once, never more than the subtotal", () => {
    const fixed = discount({ value_type: "fixed", value: 2500 });
    expect(amount(fixed, [PL3_10, BPC_5])).toBe(2500);
    expect(amount(fixed, [line("p", "X", 1, 1000, 1)])).toBe(1000);
  });

  it("never produces a negative total, even at 100%", () => {
    const result = evaluateDiscount(discount({ value: 100 }), [PL3_10], FIXED_NOW);
    expect(result.ok && result.application.amountCents).toBe(12_000);
  });

  it("splits the amount over the lines so they add up exactly", () => {
    const result = evaluateDiscount(discount({ value: 15 }), [PL3_10, BPC_5, BPC_10], FIXED_NOW);
    if (!result.ok) throw new Error("expected a discount");
    const sum = Object.values(result.application.lineDiscounts).reduce((a, b) => a + b, 0);
    expect(sum).toBe(result.application.amountCents);
  });
});

describe("allocateAcrossLines", () => {
  it("adds up exactly and hands leftover cents to the largest remainders", () => {
    const lines = [
      { productId: "a", subtotalCents: 3333 },
      { productId: "b", subtotalCents: 3333 },
      { productId: "c", subtotalCents: 3334 },
    ];
    const parts = allocateAcrossLines(100, lines);
    expect(Object.values(parts).reduce((a, b) => a + b, 0)).toBe(100);
    expect(parts.c).toBe(34);
  });

  it("is empty for nothing to split", () => {
    expect(allocateAcrossLines(0, [{ productId: "a", subtotalCents: 100 }])).toEqual({});
  });
});

describe("products discounts", () => {
  const targets = [{ product_name: "BPC-157" }];

  it("covers every strength of a chosen product, by name without case", () => {
    const d = discount({ kind: "products", targets: [{ product_name: "bpc-157" }], value: 20 });
    const result = evaluateDiscount(d, [PL3_10, BPC_5, BPC_10], FIXED_NOW);
    if (!result.ok) throw new Error("expected a discount");
    expect(result.application.lineDiscounts).toEqual({ p2: 600, p3: 1000 });
  });

  it("covers a single strength only when one is chosen", () => {
    const d = discount({
      kind: "products",
      targets: [{ product_name: "BPC-157", product_id: "p3", strength_mg: 10 }],
      value: 20,
    });
    const result = evaluateDiscount(d, [BPC_5, BPC_10], FIXED_NOW);
    if (!result.ok) throw new Error("expected a discount");
    expect(result.application.lineDiscounts).toEqual({ p3: 1000 });
  });

  it("rounds each eligible line on its own", () => {
    const d = discount({ kind: "products", targets, value: 15 });
    // 15% of 3333 = 499.95 -> 500; 15% of 3333 again -> 500 (two lines).
    const result = evaluateDiscount(
      d,
      [line("a", "BPC-157", 5, 3333, 1), line("b", "BPC-157", 10, 3333, 1)],
      FIXED_NOW,
    );
    expect(result.ok && result.application.amountCents).toBe(1000);
  });

  it("takes a fixed amount per vial, capped at the line", () => {
    const d = discount({ kind: "products", targets, value_type: "fixed", value: 500 });
    expect(amount(d, [line("a", "BPC-157", 5, 3000, 3)])).toBe(1500);
    expect(amount(d, [line("a", "BPC-157", 5, 300, 2)])).toBe(600);
  });

  it("does not apply when no chosen product is in the cart", () => {
    const d = discount({ kind: "products", targets, value: 20 });
    expect(evaluateDiscount(d, [PL3_10], FIXED_NOW)).toEqual({
      ok: false,
      rejection: { reason: "no_eligible_items" },
    });
  });
});

describe("minimums", () => {
  it("measures spend on the whole cart for an order discount", () => {
    const d = discount({ min_spend_cents: 15_000 });
    expect(evaluateDiscount(d, [PL3_10], FIXED_NOW)).toMatchObject({
      ok: false,
      rejection: { reason: "below_min_spend", minSpendCents: 15_000 },
    });
    expect(amount(d, [PL3_10, BPC_5])).toBe(1500);
  });

  it("measures spend and items on the chosen products only for a products discount", () => {
    const d = discount({
      kind: "products",
      targets: [{ product_name: "BPC-157" }],
      min_spend_cents: 6000,
    });
    // Cart is large, but the chosen product lines come to $30 + $50... below? 3000+5000 = 8000 ≥ 6000.
    expect(amount(d, [PL3_10, BPC_5, BPC_10])).toBeGreaterThan(0);
    expect(evaluateDiscount(d, [PL3_10, BPC_5], FIXED_NOW)).toMatchObject({
      ok: false,
      rejection: { reason: "below_min_spend" },
    });
  });

  it("enforces a minimum item count", () => {
    const d = discount({ min_items: 3 });
    expect(evaluateDiscount(d, [BPC_5], FIXED_NOW)).toMatchObject({
      ok: false,
      rejection: { reason: "below_min_items", minItems: 3 },
    });
    expect(amount(d, [PL3_10, BPC_5])).toBeGreaterThan(0);
  });

  it("explains a missing minimum in words and nothing else", () => {
    expect(
      minimumMessage({ reason: "below_min_spend", minSpendCents: 15_000 }, "order", money),
    ).toBe("This code needs a minimum order of $150.00.");
    expect(minimumMessage({ reason: "below_min_items", minItems: 3 }, "order", money)).toBe(
      "This code needs at least 3 items.",
    );
    expect(minimumMessage({ reason: "not_active" }, "order", money)).toBeNull();
    expect(minimumMessage({ reason: "used_up" }, "order", money)).toBeNull();
  });
});

describe("dates, limits and status", () => {
  it("is scheduled before the start, expired at the end, turned off when off", () => {
    expect(discountStatus(discount({ starts_at: "2026-12-11T00:00:00.000Z" }), FIXED_NOW)).toBe(
      "scheduled",
    );
    expect(discountStatus(discount({ ends_at: "2026-12-10T12:00:00.000Z" }), FIXED_NOW)).toBe(
      "expired",
    );
    expect(discountStatus(discount({ ends_at: "2026-12-10T12:00:01.000Z" }), FIXED_NOW)).toBe(
      "active",
    );
    expect(discountStatus(discount({ turned_off: true }), FIXED_NOW)).toBe("turned_off");
  });

  it("is used up when the limit is reached", () => {
    const d = discount({ max_uses: 2, use_count: 2 });
    expect(discountStatus(d, FIXED_NOW)).toBe("used_up");
    expect(evaluateDiscount(d, [PL3_10], FIXED_NOW)).toEqual({
      ok: false,
      rejection: { reason: "used_up" },
    });
  });

  it("does not apply when it is not active", () => {
    expect(amount(discount({ turned_off: true }), [PL3_10])).toBe(0);
    expect(amount(discount({ starts_at: "2027-01-01T00:00:00.000Z" }), [PL3_10])).toBe(0);
  });
});

describe("one discount per inquiry", () => {
  const apply = (d: Discount) => {
    const result = evaluateDiscount(d, [PL3_10], FIXED_NOW);
    if (!result.ok) throw new Error("expected a discount");
    return result.application;
  };

  it("picks the most valuable", () => {
    const small = apply(discount({ id: "a", value: 5 }));
    const big = apply(discount({ id: "b", value: 20 }));
    expect(pickBestApplication([small, big])?.discount.id).toBe("b");
  });

  it("lets the typed code win a tie", () => {
    const auto = apply(discount({ id: "a", method: "automatic", value: 10 }));
    const code = apply(discount({ id: "z", method: "code", code: "LAB10", value: 10 }));
    expect(pickBestApplication([auto, code])?.discount.id).toBe("z");
  });

  it("falls to the lower id on a full tie, whatever the order", () => {
    const one = apply(discount({ id: "a", value: 10 }));
    const two = apply(discount({ id: "b", value: 10 }));
    expect(pickBestApplication([two, one])?.discount.id).toBe("a");
  });

  it("is null when nothing applies", () => {
    expect(pickBestApplication([])).toBeNull();
  });
});

describe("the top strip", () => {
  it("shows the active announcement and nothing for an ended, off, scheduled or used-up one", () => {
    const live = discount({ id: "a", announcement: "15% off this week" });
    expect(pickAnnouncement([live], FIXED_NOW)).toBe("15% off this week");

    for (const gone of [
      { ends_at: "2026-12-10T11:59:59.000Z" },
      { turned_off: true },
      { starts_at: "2026-12-20T00:00:00.000Z" },
      { max_uses: 1, use_count: 1 },
    ]) {
      expect(pickAnnouncement([discount({ announcement: "Sale", ...gone })], FIXED_NOW)).toBeNull();
    }
  });

  it("switches back to the shipping line on its own once the end passes", () => {
    const d = discount({ announcement: "This week only", ends_at: "2026-12-10T12:30:00.000Z" });
    expect(pickAnnouncement([d], new Date("2026-12-10T12:29:59.000Z"))).toBe("This week only");
    expect(pickAnnouncement([d], new Date("2026-12-10T12:30:00.000Z"))).toBeNull();
  });

  it("shows the most recently started, then the lower id", () => {
    const older = discount({
      id: "a",
      announcement: "Older",
      starts_at: "2026-12-01T00:00:00.000Z",
    });
    const newer = discount({
      id: "b",
      announcement: "Newer",
      starts_at: "2026-12-05T00:00:00.000Z",
    });
    expect(pickAnnouncement([older, newer], FIXED_NOW)).toBe("Newer");

    const sameA = discount({ id: "a", announcement: "A" });
    const sameB = discount({ id: "b", announcement: "B" });
    expect(pickAnnouncement([sameB, sameA], FIXED_NOW)).toBe("A");
  });

  it("ignores a discount with no announcement", () => {
    expect(pickAnnouncement([discount()], FIXED_NOW)).toBeNull();
  });
});

describe("sale badges", () => {
  const pub = (over: Partial<PublicAutomaticDiscount>): PublicAutomaticDiscount => ({
    id: "a",
    kind: "products",
    valueType: "percent",
    value: 10,
    targets: [{ productName: "BPC-157", productId: null, strengthMg: null }],
    minSpendCents: null,
    minItems: null,
    startsAt: "2026-12-01T00:00:00.000Z",
    endsAt: null,
    label: "Sale",
    ...over,
  });
  const product = { id: "p2", name: "BPC-157", priceCents: 3000 };

  it("shows a badge for an automatic products discount that covers the product", () => {
    expect(productBadge(product, [pub({})], money)).toBe("10% off");
    expect(productBadge(product, [pub({ valueType: "fixed", value: 500 })], money)).toBe(
      "$5.00 off",
    );
  });

  it("shows none for an order discount or a product it does not cover", () => {
    expect(productBadge(product, [pub({ kind: "order", targets: [] })], money)).toBeNull();
    expect(productBadge({ ...product, name: "PL3" }, [pub({})], money)).toBeNull();
    expect(productBadge(product, [], money)).toBeNull();
  });

  it("picks the one worth most on a vial", () => {
    expect(
      productBadge(product, [pub({ id: "a", value: 5 }), pub({ id: "b", value: 25 })], money),
    ).toBe("25% off");
  });

  it("words a percentage and a fixed amount", () => {
    expect(
      badgeText({ valueType: "percent", value: 15, minSpendCents: null, minItems: null }, money),
    ).toBe("15% off");
  });
});

describe("single strength by product id (D48)", () => {
  const single = discount({
    kind: "products",
    value: 20,
    targets: [{ product_name: "BPC-157", product_id: "p3", strength_mg: 10 }],
  });

  it("still matches after the product is renamed, because it matches the id", () => {
    const renamed = line("p3", "BPC-157 Renamed", 10, 5000, 1);
    const result = evaluateDiscount(single, [renamed], FIXED_NOW);
    expect(result.ok && result.application.lineDiscounts).toEqual({ p3: 1000 });
  });

  it("does not match another strength of the same product", () => {
    expect(evaluateDiscount(single, [BPC_5], FIXED_NOW)).toMatchObject({ ok: false });
  });

  it("does not match a different product that now carries the old name", () => {
    expect(
      evaluateDiscount(single, [line("other", "BPC-157", 10, 5000, 1)], FIXED_NOW),
    ).toMatchObject({ ok: false });
  });

  it("all strengths still matches by name, so a strength added later is covered", () => {
    const all = discount({ kind: "products", value: 20, targets: [{ product_name: "BPC-157" }] });
    const added = line("brand-new", "BPC-157", 20, 8000, 1);
    const result = evaluateDiscount(all, [added], FIXED_NOW);
    expect(result.ok && result.application.lineDiscounts).toEqual({ "brand-new": 1600 });
  });
});

describe("badge condition (D48)", () => {
  const base = { valueType: "percent" as const, value: 10 };

  it("adds a minimum spend or item count, and nothing when there is none", () => {
    expect(badgeText({ ...base, minSpendCents: 10_000, minItems: null }, money)).toBe(
      "10% off · orders over $100.00",
    );
    expect(badgeText({ ...base, minSpendCents: null, minItems: 3 }, money)).toBe(
      "10% off · 3+ items",
    );
    expect(badgeText({ ...base, minSpendCents: null, minItems: null }, money)).toBe("10% off");
    expect(
      badgeText({ valueType: "fixed", value: 500, minSpendCents: 2500, minItems: null }, money),
    ).toBe("$5.00 off · orders over $25.00");
  });

  it("is what a product card receives for a discount with a minimum", () => {
    const pub: PublicAutomaticDiscount = {
      id: "a",
      kind: "products",
      valueType: "percent",
      value: 10,
      targets: [{ productName: "BPC-157", productId: null, strengthMg: null }],
      minSpendCents: null,
      minItems: 3,
      startsAt: "2026-12-01T00:00:00.000Z",
      endsAt: null,
      label: "Sale",
    };
    expect(productBadge({ id: "p2", name: "BPC-157", priceCents: 3000 }, [pub], money)).toBe(
      "10% off · 3+ items",
    );
  });
});

describe("warnings for products that no longer match", () => {
  const catalog = [
    { id: "p1", name: "PL3" },
    { id: "p3", name: "BPC-157" },
  ];

  it("names a targeted name nobody sells any more, and a targeted id that is gone", () => {
    const warnings = targetWarnings(
      [
        { productName: "KPV", productId: null, strengthMg: null },
        { productName: "BPC-157", productId: "gone", strengthMg: 5 },
      ],
      catalog,
    );
    expect(warnings).toEqual([
      "No product named KPV any more — edit this discount",
      "No product named BPC-157 5 mg any more — edit this discount",
    ]);
  });

  it("is silent when everything still matches, by name without case or by id", () => {
    expect(
      targetWarnings(
        [
          { productName: "pl3", productId: null, strengthMg: null },
          { productName: "Old name", productId: "p3", strengthMg: 10 },
        ],
        catalog,
      ),
    ).toEqual([]);
  });

  it("treats an archived product as gone, because the catalog holds active products only", () => {
    expect(
      findUnmatchedTargets([{ productName: "PL3", productId: "p1", strengthMg: 10 }], []),
    ).toEqual(["PL3 10 mg"]);
  });
});

describe("normalizeCouponCode", () => {
  it("accepts the code however the visitor happens to type it", () => {
    for (const typed of [" research2026 ", "Research2026", "RESEARCH 2026"]) {
      expect(normalizeCouponCode(typed)).toBe("RESEARCH2026");
    }
  });

  it("keeps hyphens, strips other punctuation, bounds the length", () => {
    expect(normalizeCouponCode("research-2026")).toBe("RESEARCH-2026");
    expect(normalizeCouponCode("  re*search 2026!  ")).toBe("RESEARCH2026");
    expect(normalizeCouponCode("A".repeat(500))).toHaveLength(40);
  });
});
