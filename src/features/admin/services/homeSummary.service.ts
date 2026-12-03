import type { ActivityService } from "@/features/admin/activity/services/activity.service";
import type { ActivityEntry } from "@/features/admin/activity/types";
import type { CustomerSummaryFigures } from "@/features/admin/customers/types";
import type { AdminOrderSummary } from "@/features/admin/orders/types";
import type { AdminRole } from "@/lib/admin/roles";
import { logger } from "@/lib/logger";

/**
 * The admin home summary (D47, D51): inquiries from the last 7 days, inquiries still `new`, email
 * problems and the newest orders (both from the same two-month read), active products, and (Owner
 * only) the last 5 changes. Each figure reads on its own, so one failed read
 * shows "unavailable" for that figure and never blanks the page.
 */

export const RECENT_DAYS = 7;
export const RECENT_CHANGES = 5;
/** How many of the newest visible orders the dashboard lists. */
export const RECENT_ORDERS = 8;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface HomeSummary {
  /** Null when the figure could not be read. */
  inquiriesLast7Days: number | null;
  inquiriesNew: number | null;
  /** Visible orders in the loaded last 2 months whose email failed or is still pending. */
  emailProblems: number | null;
  /** The newest visible orders (test/spam excluded), from the same read as the 7-day count. */
  recentOrders: AdminOrderSummary[] | null;
  activeProducts: number | null;
  /** Null when it could not be read. Owner and Editor both see it (D49). */
  customers: CustomerSummaryFigures | null;
  /** Owner only. Null when it could not be read, and always null for an Editor, who never sees it. */
  activeDiscounts: number | null;
  /** Null when it could not be read; always null for an Editor, who never sees it. */
  recentChanges: ActivityEntry[] | null;
}

export interface HomeSummaryDeps {
  /** Orders of the current month and the one before, newest first (hidden ones included). */
  listRecentOrders: (months: number) => Promise<AdminOrderSummary[]>;
  countNewInquiries: () => Promise<number>;
  listProductStatuses: () => Promise<{ status: string }[]>;
  activity: Pick<ActivityService, "latest">;
  /** Customers with a visible inquiry, and how many first inquired this month (D49). */
  summarizeCustomers: () => Promise<CustomerSummaryFigures>;
  /** The number of discounts that are active right now (D48). Owner only. */
  countActiveDiscounts: () => Promise<number>;
}

async function attempt<T>(name: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    logger.error("admin_home_summary_read_failed", { read: name, error });
    return null;
  }
}

/** Visible orders created in the last `RECENT_DAYS` days. Pure. */
export function countRecent(orders: AdminOrderSummary[], now: Date): number {
  const since = now.getTime() - RECENT_DAYS * DAY_MS;
  return orders.filter((order) => !order.deletedAt && Date.parse(order.createdAt) >= since).length;
}

/** Visible orders in `orders` with an email problem. Pure. */
export function countEmailProblems(orders: AdminOrderSummary[]): number {
  return orders.filter((order) => !order.deletedAt && order.emailProblem).length;
}

/** The newest `limit` visible orders. The list arrives newest first, so this keeps its order. */
export function pickRecentOrders(
  orders: AdminOrderSummary[],
  limit: number = RECENT_ORDERS,
): AdminOrderSummary[] {
  return orders.filter((order) => !order.deletedAt).slice(0, limit);
}

export async function loadHomeSummary(
  deps: HomeSummaryDeps,
  role: AdminRole,
  now: Date = new Date(),
): Promise<HomeSummary> {
  const [recent, inquiriesNew, products, changes, activeDiscounts, customers] = await Promise.all([
    // Seven days never reach back further than the previous month.
    attempt("orders_recent", () => deps.listRecentOrders(2)),
    attempt("orders_new", deps.countNewInquiries),
    attempt("products", deps.listProductStatuses),
    // The change log is Owner only: an Editor's summary never reads it.
    role === "owner"
      ? attempt("changes", () => deps.activity.latest(now, RECENT_CHANGES))
      : Promise.resolve(null),
    // Discounts are Owner only (D48): an Editor's summary never reads them.
    role === "owner" ? attempt("discounts", deps.countActiveDiscounts) : Promise.resolve(null),
    attempt("customers", deps.summarizeCustomers),
  ]);

  return {
    inquiriesLast7Days: recent ? countRecent(recent, now) : null,
    inquiriesNew,
    emailProblems: recent ? countEmailProblems(recent) : null,
    recentOrders: recent ? pickRecentOrders(recent) : null,
    activeProducts: products ? products.filter((p) => p.status === "active").length : null,
    activeDiscounts,
    customers,
    recentChanges: changes,
  };
}
