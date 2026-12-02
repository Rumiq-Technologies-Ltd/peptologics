/**
 * Discount domain types (D48, ADR-044). Plain data, no React and no AWS, so the browser, the
 * server and the admin share one definition of what a discount is.
 *
 * Money is integer cents (ADR-002). A percentage is a whole number from 1 to 100.
 */

export type DiscountMethod = "code" | "automatic";
export type DiscountKind = "order" | "products";
export type DiscountValueType = "percent" | "fixed";

/**
 * One chosen product. `strengthMg` null means every strength of the product, which also covers a
 * strength added later; a number means that one strength only. Products are matched by name
 * because each strength is its own catalog item.
 */
export interface DiscountTarget {
  productName: string;
  strengthMg: number | null;
}

export interface Discount {
  id: string;
  method: DiscountMethod;
  kind: DiscountKind;
  valueType: DiscountValueType;
  /** Whole percent (1 to 100) or integer cents. */
  value: number;
  /** Only for `kind = "products"`. */
  targets: DiscountTarget[];
  minSpendCents: number | null;
  minItems: number | null;
  maxUses: number | null;
  oncePerCustomer: boolean;
  /** ISO 8601, UTC. */
  startsAt: string;
  endsAt: string | null;
  turnedOff: boolean;
  /** What the visitor sees beside the discount in the cart and in the emails. */
  label: string;
  /** Canonical code (upper case, no spaces). Only for `method = "code"`. */
  code: string | null;
  /** How the code is promoted, when that differs from the canonical form. */
  codeDisplay: string | null;
  /** Optional top-strip text while the discount is active. */
  announcement: string | null;
  version: number;
  useCount: number;
  totalDiscountCents: number;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Computed from the dates, the limit and the Turn off flag; never stored. */
export type DiscountStatus = "active" | "scheduled" | "expired" | "used_up" | "turned_off";

/** The part of a priced inquiry line a discount needs. */
export interface DiscountLine {
  productId: string;
  productName: string;
  strengthMg: number;
  quantity: number;
  unitPriceCents: number;
  subtotalCents: number;
}

/** Why a discount does not apply to a cart. */
export type DiscountRejection =
  | { reason: "not_active" }
  | { reason: "used_up" }
  | { reason: "no_eligible_items" }
  | { reason: "below_min_spend"; minSpendCents: number }
  | { reason: "below_min_items"; minItems: number };

/** A discount worked out against a cart. */
export interface DiscountApplication {
  discount: Discount;
  /** Integer cents off the subtotal. Never more than the subtotal; always above zero. */
  amountCents: number;
  /** Cents off each line, by product id. Adds up to `amountCents` exactly. */
  lineDiscounts: Record<string, number>;
}

/** What the order stores about the discount it received. */
export interface AppliedDiscountSnapshot {
  id: string;
  method: DiscountMethod;
  kind: DiscountKind;
  valueType: DiscountValueType;
  value: number;
  /** Code, canonical form. Only for `method = "code"`. */
  code?: string;
  /** The discount's label at the time of the order. */
  label: string;
  /** True when the order's transaction must also record the customer's use. */
  oncePerCustomer: boolean;
  amountCents: number;
  lineDiscounts: Record<string, number>;
}

/** The public face of an automatic discount, safe to ship to the browser. Never a code. */
export interface PublicAutomaticDiscount {
  id: string;
  kind: DiscountKind;
  valueType: DiscountValueType;
  value: number;
  targets: DiscountTarget[];
  minSpendCents: number | null;
  minItems: number | null;
  startsAt: string;
  endsAt: string | null;
  label: string;
}
