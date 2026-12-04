import type { OrderStatus } from "@/features/admin/orders/types";
import type { DiscountStatus } from "@/features/discounts/types";
import type { ProductStatus } from "@/features/products/types/product";
import type { StaffStatus } from "@/lib/admin/staffDirectory";

/**
 * How a status looks, in one place (D51). Red never appears here: it is for destructive and
 * irreversible actions only. Amber means "needs attention".
 */
export type StatusTone = "info" | "warning" | "success" | "success-solid" | "neutral";

export interface StatusDisplay {
  label: string;
  tone: StatusTone;
}

/** Flags that sit beside a record's own status. */
export type RecordFlag = "no_coa" | "hidden";

/**
 * Every status in the app, keyed by the existing status types. A status added to one of those
 * types makes this file fail to compile until it is given a label and a tone, so a new status
 * can never be missed silently.
 */
export const STATUS_DISPLAY = {
  order: {
    new: { label: "New", tone: "info" },
    contacted: { label: "Contacted", tone: "warning" },
    confirmed: { label: "Confirmed", tone: "success" },
    completed: { label: "Completed", tone: "success-solid" },
    cancelled: { label: "Cancelled", tone: "neutral" },
  },
  product: {
    active: { label: "Active", tone: "success" },
    out_of_stock: { label: "Out of stock", tone: "warning" },
    archived: { label: "Archived", tone: "neutral" },
  },
  discount: {
    active: { label: "Active", tone: "success" },
    scheduled: { label: "Scheduled", tone: "info" },
    expired: { label: "Expired", tone: "neutral" },
    used_up: { label: "Used up", tone: "neutral" },
    turned_off: { label: "Turned off", tone: "neutral" },
  },
  staff: {
    invited: { label: "Invited", tone: "info" },
    active: { label: "Active", tone: "success" },
    off: { label: "Turned off", tone: "neutral" },
  },
  flag: {
    no_coa: { label: "No COA", tone: "warning" },
    hidden: { label: "Hidden", tone: "neutral" },
  },
} as const satisfies {
  order: Record<OrderStatus, StatusDisplay>;
  product: Record<ProductStatus, StatusDisplay>;
  discount: Record<DiscountStatus, StatusDisplay>;
  staff: Record<StaffStatus, StatusDisplay>;
  flag: Record<RecordFlag, StatusDisplay>;
};

export type StatusDomain = keyof typeof STATUS_DISPLAY;

/** Tailwind classes per tone: tinted pill, and the dot colour. Tokens only. */
export const TONE_CLASSES: Record<StatusTone, { pill: string; dot: string }> = {
  info: { pill: "bg-info-bg text-info", dot: "bg-info" },
  warning: { pill: "bg-warning-bg text-warning", dot: "bg-warning" },
  success: { pill: "bg-success-bg text-success", dot: "bg-success" },
  "success-solid": { pill: "bg-success-bg text-success border-success/40", dot: "bg-success" },
  neutral: {
    pill: "bg-neutral-pill text-neutral-pill-foreground",
    dot: "bg-ink-500",
  },
};
