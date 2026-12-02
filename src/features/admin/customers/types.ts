import type { AdminActor, OrderStatus } from "@/features/admin/orders/types";

/** One row of the customers list: contact basics and both totals (D49). */
export interface AdminCustomerSummary {
  /** A random id: it is what the URL carries, never the email. */
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  country: string;
  /** ISO 8601, UTC. Every inquiry counts for these two dates, hidden ones included. */
  firstInquiryAt: string;
  lastInquiryAt: string;
  /** Not hidden as test or spam. */
  inquiryCount: number;
  inquiredCents: number;
  /** Visible orders marked completed. */
  completedCount: number;
  completedCents: number;
  tags: string[];
}

export interface AdminCustomer extends AdminCustomerSummary {
  address: string;
  apartment: string | null;
  zipCode: string;
  /** Staff-only text. Null when there is none. */
  notes: string | null;
  /** Optimistic-lock counter for notes and tags. 0 until staff first save one. */
  version: number;
}

/** An order on the customer's page. The order itself holds the personal data. */
export interface CustomerOrderRow {
  orderId: string;
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  totalCents: number;
  hidden: boolean;
}

export interface AdminCustomerDetail {
  customer: AdminCustomer;
  /** Newest first. */
  orders: CustomerOrderRow[];
}

export const CUSTOMER_SORTS = ["last", "inquiries", "inquired", "completed"] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

export const CUSTOMER_SORT_LABELS: Record<CustomerSort, string> = {
  last: "Last inquiry",
  inquiries: "Number of inquiries",
  inquired: "Inquired total",
  completed: "Completed total",
};

/** What the list and the export both filter by. Parsed from the address bar. */
export interface CustomerListQuery {
  search: string;
  sort: CustomerSort;
  tag: string;
  /** Also show customers whose orders are all hidden as test or spam. */
  includeHiddenOnly: boolean;
}

export type CustomerActor = AdminActor;

export interface CustomerSummaryFigures {
  /** Customers with at least one visible inquiry. */
  total: number;
  /** Of those, first inquired this UTC month. */
  newThisMonth: number;
}
