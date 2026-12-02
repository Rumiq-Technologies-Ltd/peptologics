import { describe, expect, it } from "vitest";

import { createDiscountService } from "@/features/discounts/services/discount.service";
import { FakeDiscountRepository, FIXED_NOW } from "@/features/discounts/services/discount.fixtures";
import { toDiscount } from "@/features/discounts/services/discount.mapper";
import {
  LEGACY_DISCOUNTS,
  buildLegacyDiscountItems,
} from "@/features/discounts/seed/legacyDiscounts";
import { discountDisplayCode, evaluateDiscount } from "@/features/discounts/utils/evaluate";

/**
 * The seven migrated codes must give exactly what the old in-code table gave (D48): the same
 * percent off the whole order, rounded the same way, never more than the subtotal.
 */

/** The old rule, written out: round(subtotal x percent / 100), clamped to the subtotal. */
function oldAmount(subtotalCents: number, percent: number): number {
  if (subtotalCents <= 0) return 0;
  return Math.min(Math.round((subtotalCents * percent) / 100), subtotalCents);
}

const EXPECTED: Record<string, { percent: number; shown: string }> = {
  RESEARCH2026: { percent: 15, shown: "RESEARCH2026" },
  TIMTIM: { percent: 10, shown: "TimTim" },
  MOBIOHACK: { percent: 10, shown: "MO.BIOHACK" },
  VINCENT: { percent: 10, shown: "Vincent" },
  MSK: { percent: 10, shown: "MSK" },
  ZARMEENA: { percent: 10, shown: "Zarmeena" },
  TONYBLACK: { percent: 10, shown: "Tony Black" },
};

const SUBTOTALS = [1, 99, 5001, 12_000, 33_333, 250_000];

describe("the seven migrated codes", () => {
  it("are exactly the seven that were live", () => {
    expect(LEGACY_DISCOUNTS.map((legacy) => legacy.code).sort()).toEqual(
      Object.keys(EXPECTED).sort(),
    );
    expect(new Set(LEGACY_DISCOUNTS.map((legacy) => legacy.id)).size).toBe(7);
  });

  for (const legacy of LEGACY_DISCOUNTS) {
    const expected = EXPECTED[legacy.code];

    it(`${legacy.code}: same amount as before, whole order, no end, no limit`, () => {
      const { discount } = buildLegacyDiscountItems(legacy, "2026-12-01T00:00:00.000Z");
      const d = toDiscount(discount);

      expect(d).toMatchObject({
        method: "code",
        kind: "order",
        valueType: "percent",
        value: expected?.percent,
        endsAt: null,
        maxUses: null,
        minSpendCents: null,
        minItems: null,
        oncePerCustomer: false,
      });
      expect(discountDisplayCode(d)).toBe(expected?.shown);

      for (const subtotal of SUBTOTALS) {
        const result = evaluateDiscount(
          d,
          [
            {
              productId: "p",
              productName: "X",
              strengthMg: 1,
              quantity: 1,
              unitPriceCents: subtotal,
              subtotalCents: subtotal,
            },
          ],
          FIXED_NOW,
        );
        expect(result.ok ? result.application.amountCents : 0).toBe(
          oldAmount(subtotal, expected?.percent ?? 0),
        );
      }
    });
  }

  it("are found however the visitor types them", async () => {
    const built = LEGACY_DISCOUNTS.map((legacy) =>
      buildLegacyDiscountItems(legacy, "2026-12-01T00:00:00.000Z"),
    );
    const service = createDiscountService({
      repository: new FakeDiscountRepository(
        built.map((entry) => entry.discount),
        Object.fromEntries(LEGACY_DISCOUNTS.map((legacy) => [legacy.code, legacy.id])),
      ),
    });
    const lines = [
      {
        productId: "p",
        productName: "X",
        strengthMg: 1,
        quantity: 1,
        unitPriceCents: 12_000,
        subtotalCents: 12_000,
      },
    ];

    for (const typed of [" research2026 ", "mo.biohack", "Tony  Black", "timtim"]) {
      const result = await service.checkCode(typed, lines, FIXED_NOW);
      expect(result.valid).toBe(true);
    }
    expect(await service.checkCode("NOPE", lines, FIXED_NOW)).toEqual({
      valid: false,
      message: "That code is not valid.",
    });
  });
});
