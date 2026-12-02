/**
 * The seven discount codes the site accepted before Phase 7 (D48, ADR-044), as DynamoDB items.
 *
 * Used only by `scripts/seed-discounts.ts`, which copies them into a table once, and by their test.
 * Nothing in the app imports this file, so the codes are not in any browser bundle. Each keeps
 * exactly its old behaviour: the same percent off the whole order, no end date, no limit, no
 * minimum, and the same promoted spelling. The ids are fixed UUIDs so the seed is repeatable and
 * every environment holds the same discount under the same id.
 *
 * Kept relative-import only, so plain Node can run it without the `@/` alias.
 */

import {
  buildDiscountCodeGuard,
  buildDiscountItem,
  type Item,
} from "../../../lib/dynamodb/entities.ts";

interface LegacyDiscount {
  id: string;
  /** Canonical code: upper case, no spaces or punctuation except hyphens. */
  code: string;
  /** How the code was promoted, when that differs from the canonical form. */
  display?: string;
  percent: number;
}

const PARTNER_PERCENT = 10;

export const LEGACY_DISCOUNTS: readonly LegacyDiscount[] = [
  { id: "197e1572-c9c5-532e-9a3c-1143cf6b623b", code: "RESEARCH2026", percent: 15 },
  {
    id: "a89fb68d-e7d1-52cf-9509-3fb9f221272a",
    code: "TIMTIM",
    display: "TimTim",
    percent: PARTNER_PERCENT,
  },
  {
    id: "e45466a3-909a-577b-85e1-dc939bc27a54",
    code: "MOBIOHACK",
    display: "MO.BIOHACK",
    percent: PARTNER_PERCENT,
  },
  {
    id: "c28317a8-0c37-5dd7-a240-c4c8b994bc97",
    code: "VINCENT",
    display: "Vincent",
    percent: PARTNER_PERCENT,
  },
  { id: "ca60ba71-af96-5cca-b778-ba98081e2bda", code: "MSK", percent: PARTNER_PERCENT },
  {
    id: "f8b36092-cd92-583d-9257-0661668c504c",
    code: "ZARMEENA",
    display: "Zarmeena",
    percent: PARTNER_PERCENT,
  },
  {
    id: "8cd8f792-d827-5c22-8c9c-1c8b4e08a13c",
    code: "TONYBLACK",
    display: "Tony Black",
    percent: PARTNER_PERCENT,
  },
];

/** The codes were live well before this date, so they are already "started". */
export const LEGACY_STARTS_AT = "2026-01-01T00:00:00.000Z";

/** The discount item and the code guard for one legacy code. */
export function buildLegacyDiscountItems(
  legacy: LegacyDiscount,
  createdAt: string,
): { discount: Item; guard: Item } {
  return {
    discount: buildDiscountItem({
      id: legacy.id,
      method: "code",
      kind: "order",
      value_type: "percent",
      value: legacy.percent,
      targets: [],
      once_per_customer: false,
      starts_at: LEGACY_STARTS_AT,
      turned_off: false,
      label: `${legacy.percent}% off your order`,
      code: legacy.code,
      code_display: legacy.display,
      version: 1,
      use_count: 0,
      total_discount_cents: 0,
      created_at: createdAt,
      updated_at: createdAt,
    }),
    guard: buildDiscountCodeGuard(legacy.code, legacy.id, createdAt),
  };
}
