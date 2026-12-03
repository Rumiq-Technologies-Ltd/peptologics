import type { AdminDiscount } from "@/features/admin/discounts/types";
import type { DiscountStatus } from "@/features/discounts/types";

import type { DiscountListFilters } from "./discountDisplay";

/** The list's filters as they live in the page address (`?status=`, `?method=`, `?q=`). */

const STATUSES: readonly DiscountStatus[] = [
  "active",
  "scheduled",
  "expired",
  "used_up",
  "turned_off",
];

export function parseDiscountStatus(value: string | undefined): DiscountListFilters["status"] {
  return STATUSES.find((status) => status === value) ?? "all";
}

export function parseDiscountMethod(value: string | undefined): DiscountListFilters["method"] {
  return value === "code" || value === "automatic" ? value : "all";
}

/** The list address for a set of filters. The default (everything) is the bare path. */
export function buildDiscountsHref(filters: DiscountListFilters): string {
  const params = new URLSearchParams();
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.method !== "all") params.set("method", filters.method);
  const search = filters.search.trim();
  if (search) params.set("q", search);
  const query = params.toString();
  return query ? `/admin/discounts?${query}` : "/admin/discounts";
}

/** Discounts per status, for the tab counts. Counts ignore the search and the method filter. */
export function countByDiscountStatus(
  discounts: readonly AdminDiscount[],
): Record<DiscountStatus | "all", number> {
  const counts: Record<DiscountStatus | "all", number> = {
    all: discounts.length,
    active: 0,
    scheduled: 0,
    expired: 0,
    used_up: 0,
    turned_off: 0,
  };
  for (const discount of discounts) counts[discount.status] += 1;
  return counts;
}
