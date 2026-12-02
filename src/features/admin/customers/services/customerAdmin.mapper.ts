import type {
  AdminCustomer,
  AdminCustomerSummary,
  CustomerOrderRow,
} from "@/features/admin/customers/types";
import { ORDER_STATUSES, type OrderStatus } from "@/features/admin/orders/types";
import type { Item } from "@/lib/dynamodb/entities";

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** A stored customer item to a list row. */
export function toCustomerSummary(item: Item): AdminCustomerSummary {
  const created = String(item.created_at ?? "");

  return {
    id: String(item.id),
    name: String(item.name ?? ""),
    email: String(item.email ?? ""),
    phone: String(item.phone ?? ""),
    city: String(item.city ?? ""),
    state: String(item.state ?? ""),
    country: String(item.country ?? ""),
    firstInquiryAt: text(item.first_inquiry_at) ?? created,
    lastInquiryAt: text(item.last_inquiry_at) ?? created,
    inquiryCount: count(item.inquiry_count),
    inquiredCents: count(item.inquired_cents),
    completedCount: count(item.completed_count),
    completedCents: count(item.completed_cents),
    tags: Array.isArray(item.tags) ? item.tags.filter((tag) => typeof tag === "string") : [],
  };
}

export function toAdminCustomer(item: Item): AdminCustomer {
  return {
    ...toCustomerSummary(item),
    address: String(item.address ?? ""),
    apartment: text(item.apartment),
    zipCode: String(item.zip_code ?? ""),
    notes: text(item.notes),
    version: typeof item.version === "number" ? item.version : 0,
  };
}

function orderStatus(value: unknown): OrderStatus {
  return ORDER_STATUSES.find((status) => status === value) ?? "new";
}

export function toCustomerOrderRow(item: Item): CustomerOrderRow {
  return {
    orderId: String(item.order_id),
    orderNumber: String(item.order_number),
    createdAt: String(item.created_at),
    status: orderStatus(item.status),
    totalCents: count(item.total_cents),
    hidden: item.hidden === true,
  };
}
