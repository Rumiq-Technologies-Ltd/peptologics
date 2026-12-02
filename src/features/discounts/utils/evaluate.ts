import type {
  Discount,
  PublicAutomaticDiscount,
  DiscountApplication,
  DiscountLine,
  DiscountRejection,
  DiscountStatus,
  DiscountTarget,
} from "@/features/discounts/types";

/**
 * What a discount is worth against a cart, in integer cents (ADR-002, ADR-044).
 *
 * Pure functions, no React, no storage and no clock of their own (the caller passes `now`), so
 * the browser preview and the server's authoritative check run the same code. The server stays
 * the judge: it re-runs this at submit time from its own catalog read.
 *
 * Rounding rules, stated once:
 * - Percent off the order: `round(subtotal × percent / 100)`, the rule the seven original codes
 *   have always used. Clamped to the subtotal.
 * - Fixed amount off the order: the amount once, clamped to the subtotal.
 * - Percent off products: each eligible line rounds on its own, `round(line × percent / 100)`.
 * - Fixed amount off products: the amount per unit of an eligible line, clamped to that line.
 * - An order-wide amount is then split over the lines in proportion to their subtotals, rounded
 *   down, with the leftover cents handed one each to the lines with the largest remainders (ties
 *   go to the earlier line). So the line amounts add up to the total exactly.
 */

export function discountStatus(discount: Discount, now: Date): DiscountStatus {
  if (discount.turnedOff) return "turned_off";

  const at = now.getTime();
  if (Date.parse(discount.startsAt) > at) return "scheduled";
  if (discount.endsAt !== null && Date.parse(discount.endsAt) <= at) return "expired";
  if (discount.maxUses !== null && discount.useCount >= discount.maxUses) return "used_up";

  return "active";
}

/**
 * True when a line is one of the chosen products: by id for a single strength, by name (without
 * case) for "every strength", so a strength added later is covered.
 */
export function lineMatchesTargets(
  line: Pick<DiscountLine, "productId" | "productName">,
  targets: readonly DiscountTarget[],
): boolean {
  const name = line.productName.trim().toLowerCase();

  return targets.some((target) =>
    target.productId !== null
      ? target.productId === line.productId
      : target.productName.trim().toLowerCase() === name,
  );
}

function percentOf(amountCents: number, percent: number): number {
  return Math.round((amountCents * percent) / 100);
}

/** Splits `totalCents` over the lines by their subtotals; the parts add up to the total. */
export function allocateAcrossLines(
  totalCents: number,
  lines: readonly Pick<DiscountLine, "productId" | "subtotalCents">[],
): Record<string, number> {
  const base = lines.reduce((sum, line) => sum + line.subtotalCents, 0);
  const result: Record<string, number> = {};
  if (base <= 0 || totalCents <= 0) return result;

  const parts = lines.map((line, index) => {
    const exact = (totalCents * line.subtotalCents) / base;
    const floor = Math.floor(exact);
    return { index, productId: line.productId, floor, remainder: exact - floor };
  });

  let leftover = totalCents - parts.reduce((sum, part) => sum + part.floor, 0);
  const byRemainder = [...parts].sort((a, b) => b.remainder - a.remainder || a.index - b.index);

  for (const part of byRemainder) {
    if (leftover <= 0) break;
    part.floor += 1;
    leftover -= 1;
  }

  for (const part of parts) {
    if (part.floor > 0) result[part.productId] = part.floor;
  }

  return result;
}

export type EvaluationResult =
  { ok: true; application: DiscountApplication } | { ok: false; rejection: DiscountRejection };

/** Works out one discount against a priced cart. */
export function evaluateDiscount(
  discount: Discount,
  lines: readonly DiscountLine[],
  now: Date,
): EvaluationResult {
  const status = discountStatus(discount, now);
  if (status === "used_up") return { ok: false, rejection: { reason: "used_up" } };
  if (status !== "active") return { ok: false, rejection: { reason: "not_active" } };

  const eligible =
    discount.kind === "order"
      ? [...lines]
      : lines.filter((line) => lineMatchesTargets(line, discount.targets));

  if (eligible.length === 0) return { ok: false, rejection: { reason: "no_eligible_items" } };

  // The minimum is measured on the lines the discount covers (D48: products, the chosen ones).
  const spend = eligible.reduce((sum, line) => sum + line.subtotalCents, 0);
  const items = eligible.reduce((sum, line) => sum + line.quantity, 0);

  if (discount.minSpendCents !== null && spend < discount.minSpendCents) {
    return {
      ok: false,
      rejection: { reason: "below_min_spend", minSpendCents: discount.minSpendCents },
    };
  }
  if (discount.minItems !== null && items < discount.minItems) {
    return { ok: false, rejection: { reason: "below_min_items", minItems: discount.minItems } };
  }

  let lineDiscounts: Record<string, number> = {};

  if (discount.kind === "order") {
    const raw =
      discount.valueType === "percent" ? percentOf(spend, discount.value) : discount.value;
    lineDiscounts = allocateAcrossLines(Math.min(raw, spend), eligible);
  } else {
    for (const line of eligible) {
      const raw =
        discount.valueType === "percent"
          ? percentOf(line.subtotalCents, discount.value)
          : discount.value * line.quantity;
      const cents = Math.min(raw, line.subtotalCents);
      if (cents > 0) lineDiscounts[line.productId] = cents;
    }
  }

  const amountCents = Object.values(lineDiscounts).reduce((sum, cents) => sum + cents, 0);
  if (amountCents <= 0) return { ok: false, rejection: { reason: "no_eligible_items" } };

  return { ok: true, application: { discount, amountCents, lineDiscounts } };
}

/**
 * One discount per inquiry: the most valuable wins. On a tie the typed code wins (the visitor
 * asked for it), then the lower id so the answer never depends on read order.
 */
export function pickBestApplication(
  applications: readonly DiscountApplication[],
): DiscountApplication | null {
  const sorted = [...applications].sort((a, b) => {
    if (b.amountCents !== a.amountCents) return b.amountCents - a.amountCents;
    if (a.discount.method !== b.discount.method) return a.discount.method === "code" ? -1 : 1;
    return a.discount.id.localeCompare(b.discount.id);
  });

  return sorted[0] ?? null;
}

/** How a discount's code is written for the visitor: the promoted form when there is one. */
export function discountDisplayCode(discount: Pick<Discount, "code" | "codeDisplay">): string {
  return discount.codeDisplay ?? discount.code ?? "";
}

/** Plain-language reason a typed code needs more in the cart. `null` for the generic ones. */
export function minimumMessage(
  rejection: DiscountRejection,
  kind: Discount["kind"] = "order",
  formatCents: (cents: number) => string,
): string | null {
  const scope = kind === "products" ? " of the eligible products" : "";

  if (rejection.reason === "below_min_spend") {
    return `This code needs a minimum order of ${formatCents(rejection.minSpendCents)}${scope}.`;
  }
  if (rejection.reason === "below_min_items") {
    return `This code needs at least ${rejection.minItems} item${rejection.minItems === 1 ? "" : "s"}${scope}.`;
  }
  return null;
}

/** Highest-priority announcement among the active discounts: latest start, then lower id (D48). */
export function pickAnnouncement(discounts: readonly Discount[], now: Date): string | null {
  const live = discounts.filter(
    (discount) => discount.announcement !== null && discountStatus(discount, now) === "active",
  );

  live.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt) || a.id.localeCompare(b.id));

  return live[0]?.announcement ?? null;
}

/**
 * The short badge text for an automatic product discount, with its condition when it has one:
 * "10% off", "10% off · orders over $100", "10% off · 3+ items". Kept short for a phone.
 */
export function badgeText(
  discount: Pick<Discount, "valueType" | "value" | "minSpendCents" | "minItems">,
  formatCents: (cents: number) => string,
): string {
  const value =
    discount.valueType === "percent"
      ? `${discount.value}% off`
      : `${formatCents(discount.value)} off`;

  if (discount.minSpendCents !== null) {
    return `${value} · orders over ${formatCents(discount.minSpendCents)}`;
  }
  if (discount.minItems !== null) return `${value} · ${discount.minItems}+ items`;

  return value;
}

/** A public automatic discount as an evaluable one, so the cart preview uses the same rules. */
export function publicToDiscount(pub: PublicAutomaticDiscount): Discount {
  return {
    id: pub.id,
    method: "automatic",
    kind: pub.kind,
    valueType: pub.valueType,
    value: pub.value,
    targets: pub.targets,
    minSpendCents: pub.minSpendCents,
    minItems: pub.minItems,
    maxUses: null,
    oncePerCustomer: false,
    startsAt: pub.startsAt,
    endsAt: pub.endsAt,
    turnedOff: false,
    label: pub.label,
    code: null,
    codeDisplay: null,
    announcement: null,
    version: 0,
    useCount: 0,
    totalDiscountCents: 0,
    lastUsedAt: null,
    createdAt: pub.startsAt,
    updatedAt: pub.startsAt,
  };
}

/**
 * The sale badge for a product card (D48): only an automatic discount of the "products" kind
 * that covers the product. If several do, the one worth the most on a single vial. No crossed-out
 * price and no price change anywhere: the badge is text only.
 */
export function productBadge(
  product: { id: string; name: string; priceCents: number },
  automatic: readonly PublicAutomaticDiscount[],
  formatCents: (cents: number) => string,
): string | null {
  const candidates = automatic
    .filter(
      (discount) =>
        discount.kind === "products" &&
        lineMatchesTargets({ productId: product.id, productName: product.name }, discount.targets),
    )
    .map((discount) => ({
      discount,
      perVial:
        discount.valueType === "percent"
          ? percentOf(product.priceCents, discount.value)
          : Math.min(discount.value, product.priceCents),
    }))
    .filter((candidate) => candidate.perVial > 0)
    .sort((a, b) => b.perVial - a.perVial || a.discount.id.localeCompare(b.discount.id));

  const best = candidates[0]?.discount;
  return best ? badgeText(best, formatCents) : null;
}

/** A catalog item as far as target matching needs it. */
export interface CatalogItemRef {
  id: string;
  name: string;
}

/**
 * The chosen products that match no active product any more (D48): a name nobody sells, or an id
 * that is gone or archived. Each is returned as the words staff should see.
 */
export function findUnmatchedTargets(
  targets: readonly DiscountTarget[],
  catalog: readonly CatalogItemRef[],
): string[] {
  return targets.flatMap((target) => {
    if (target.productId !== null) {
      return catalog.some((item) => item.id === target.productId)
        ? []
        : [
            target.strengthMg === null
              ? target.productName
              : `${target.productName} ${target.strengthMg} mg`,
          ];
    }

    const name = target.productName.trim().toLowerCase();
    return catalog.some((item) => item.name.trim().toLowerCase() === name)
      ? []
      : [target.productName];
  });
}

/** "No product named X any more — edit this discount" for each unmatched target. */
export function targetWarnings(
  targets: readonly DiscountTarget[],
  catalog: readonly CatalogItemRef[],
): string[] {
  return findUnmatchedTargets(targets, catalog).map(
    (label) => `No product named ${label} any more — edit this discount`,
  );
}
