import { ORDER_NUMBER_PATTERN } from "@/features/admin/orders/validation/order.schema";
import type { AdminOrderSummary, OrderStatus } from "@/features/admin/orders/types";
import { ORDER_STATUSES } from "@/features/admin/orders/types";
import { MAX_MONTHS } from "@/features/admin/orders/utils/orderMonths";

export interface OrderListFilters {
  status: OrderStatus | "all";
  search: string;
  showHidden: boolean;
}

export const DEFAULT_ORDER_FILTERS: OrderListFilters = {
  status: "all",
  search: "",
  showHidden: false,
};

/** The periods the selector offers, in months, as `?months=` carries them. */
export const PERIOD_MONTHS = [1, 3, 6, 12, MAX_MONTHS] as const;

export const PERIOD_LABELS: Record<(typeof PERIOD_MONTHS)[number], string> = {
  1: "This month",
  3: "Last 3 months",
  6: "Last 6 months",
  12: "Last 12 months",
  60: "All (5 years)",
};

/** The period in a sentence: "this month", "the last 3 months", "the last 5 years". */
export function periodPhrase(months: number): string {
  if (months <= 1) return "this month";
  if (months >= MAX_MONTHS) return "the last 5 years";
  return `the last ${months} months`;
}

/** `?months=` from the address bar, rounded up to the nearest period the selector offers. */
export function parseMonths(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return PERIOD_MONTHS[0];
  return PERIOD_MONTHS.find((period) => period >= parsed) ?? MAX_MONTHS;
}

/** Everything the orders list keeps in its address. */
export interface OrdersQuery extends OrderListFilters {
  months: number;
}

/** The orders address for a query. Defaults are left out so the plain list has a plain address. */
export function buildOrdersHref(query: OrdersQuery): string {
  const params = new URLSearchParams();
  if (query.status !== "all") params.set("status", query.status);
  if (query.search.trim()) params.set("q", query.search.trim());
  if (query.months !== PERIOD_MONTHS[0]) params.set("months", String(query.months));
  if (query.showHidden) params.set("hidden", "1");
  const text = params.toString();
  return text ? `/admin/orders?${text}` : "/admin/orders";
}

/** How many orders each status has, among those that pass the search and the hidden switch. */
export function countByStatus(
  orders: readonly AdminOrderSummary[],
  filters: Pick<OrderListFilters, "search" | "showHidden">,
): Record<OrderStatus | "all", number> {
  const counts: Record<OrderStatus | "all", number> = {
    all: 0,
    new: 0,
    contacted: 0,
    confirmed: 0,
    completed: 0,
    cancelled: 0,
  };
  for (const order of filterOrders(orders, { ...filters, status: "all" })) {
    counts.all += 1;
    counts[order.status] += 1;
  }
  return counts;
}

/** A status from the address bar, or "all" when it is missing or not one of the five. */
export function parseStatusFilter(value: string | undefined): OrderStatus | "all" {
  return ORDER_STATUSES.find((status) => status === value) ?? "all";
}

/**
 * Filters the orders already loaded. Search matches the order number, the customer's name or
 * their email, so it reaches only the months on screen (the page says so).
 */
export function filterOrders(
  orders: readonly AdminOrderSummary[],
  filters: OrderListFilters,
): AdminOrderSummary[] {
  const needle = filters.search.trim().toLowerCase();

  return orders.filter((order) => {
    if (!filters.showHidden && order.deletedAt) return false;
    if (filters.status !== "all" && order.status !== filters.status) return false;
    if (!needle) return true;

    return [order.orderNumber, order.customerName, order.email].some((field) =>
      field.toLowerCase().includes(needle),
    );
  });
}

/** The order number typed into the search box, normalised, when it is a whole one. */
export function typedOrderNumber(search: string): string | null {
  const candidate = search.trim().toUpperCase();
  return ORDER_NUMBER_PATTERN.test(candidate) ? candidate : null;
}
