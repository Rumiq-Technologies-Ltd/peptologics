import type { AdminDiscount } from "@/features/admin/discounts/types";
import type { DiscountStatus } from "@/features/discounts/types";
import { discountDisplayCode } from "@/features/discounts/utils/evaluate";
import { formatCurrencyExact } from "@/utils/formatCurrency";

/** Plain-language labels for the Discounts screens. Pure, so they are testable without React. */

export const STATUS_LABELS: Record<DiscountStatus, string> = {
  active: "Active",
  scheduled: "Scheduled",
  expired: "Expired",
  used_up: "Used up",
  turned_off: "Turned off",
};

export const STATUS_BADGE: Record<DiscountStatus, string> = {
  active: "bg-emerald-100 text-emerald-900",
  scheduled: "bg-sky-100 text-sky-900",
  expired: "bg-ink-200 text-ink-800",
  used_up: "bg-amber-100 text-amber-900",
  turned_off: "bg-ink-200 text-ink-800",
};

export function describeValue(discount: Pick<AdminDiscount, "valueType" | "value">): string {
  return discount.valueType === "percent"
    ? `${discount.value}% off`
    : `${formatCurrencyExact(discount.value)} off`;
}

export function describeAppliesTo(discount: Pick<AdminDiscount, "kind" | "targets">): string {
  if (discount.kind === "order") return "Whole order";

  const count = discount.targets.length;
  const first = discount.targets[0];
  if (!first) return "No products";
  const name = (target: typeof first) =>
    target.strengthMg === null
      ? target.productName
      : `${target.productName} ${target.strengthMg} mg`;

  return count === 1 ? name(first) : `${name(first)} and ${count - 1} more`;
}

export function describeMinimum(
  discount: Pick<AdminDiscount, "minSpendCents" | "minItems">,
): string {
  if (discount.minSpendCents !== null)
    return `${formatCurrencyExact(discount.minSpendCents)} minimum`;
  if (discount.minItems !== null) return `${discount.minItems}+ items`;
  return "No minimum";
}

/** The name staff look for: the code when there is one, the label otherwise. */
export function discountTitle(discount: AdminDiscount): string {
  return discount.method === "code" ? discountDisplayCode(discount) : discount.label;
}

export interface DiscountListFilters {
  status: DiscountStatus | "all";
  method: AdminDiscount["method"] | "all";
  search: string;
}

export const DEFAULT_DISCOUNT_FILTERS: DiscountListFilters = {
  status: "all",
  method: "all",
  search: "",
};

export function filterDiscounts(
  discounts: readonly AdminDiscount[],
  filters: DiscountListFilters,
): AdminDiscount[] {
  const needle = filters.search.trim().toLowerCase();

  return discounts.filter((discount) => {
    if (filters.status !== "all" && discount.status !== filters.status) return false;
    if (filters.method !== "all" && discount.method !== filters.method) return false;
    if (!needle) return true;
    return (
      discount.label.toLowerCase().includes(needle) ||
      (discount.code ?? "").toLowerCase().includes(needle) ||
      discountDisplayCode(discount).toLowerCase().includes(needle)
    );
  });
}
