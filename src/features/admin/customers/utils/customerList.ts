import {
  CUSTOMER_SORTS,
  type AdminCustomerSummary,
  type CustomerListQuery,
  type CustomerSort,
} from "@/features/admin/customers/types";

/** Longest search text read from the address bar. */
const MAX_SEARCH_LENGTH = 100;

export const DEFAULT_CUSTOMER_QUERY: CustomerListQuery = {
  search: "",
  sort: "last",
  tag: "",
  includeHiddenOnly: false,
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** The list's filter from the address bar. Anything unknown falls back to the default. */
export function parseCustomerQuery(
  params: Record<string, string | string[] | undefined>,
): CustomerListQuery {
  const sort = first(params.sort);

  return {
    search: first(params.q).trim().slice(0, MAX_SEARCH_LENGTH),
    sort: CUSTOMER_SORTS.find((candidate) => candidate === sort) ?? DEFAULT_CUSTOMER_QUERY.sort,
    tag: first(params.tag).trim().toLowerCase().slice(0, 30),
    includeHiddenOnly: first(params.hidden) === "1",
  };
}

/** The address-bar form of a query, so a link or the export can carry the same filter. */
export function customerQueryString(query: CustomerListQuery): string {
  const params = new URLSearchParams();
  if (query.search) params.set("q", query.search);
  if (query.sort !== DEFAULT_CUSTOMER_QUERY.sort) params.set("sort", query.sort);
  if (query.tag) params.set("tag", query.tag);
  if (query.includeHiddenOnly) params.set("hidden", "1");
  return params.toString();
}

const SORT_VALUE: Record<CustomerSort, (customer: AdminCustomerSummary) => number | string> = {
  last: (customer) => customer.lastInquiryAt,
  inquiries: (customer) => customer.inquiryCount,
  inquired: (customer) => customer.inquiredCents,
  completed: (customer) => customer.completedCents,
};

/** Search, tag filter and sort, largest or newest first. Pure: the data comes from one Query. */
export function applyCustomerQuery(
  customers: readonly AdminCustomerSummary[],
  query: CustomerListQuery,
): AdminCustomerSummary[] {
  const needle = query.search.toLowerCase();
  const value = SORT_VALUE[query.sort];

  return customers
    .filter((customer) => query.includeHiddenOnly || customer.inquiryCount > 0)
    .filter((customer) => !query.tag || customer.tags.includes(query.tag))
    .filter(
      (customer) =>
        !needle ||
        customer.name.toLowerCase().includes(needle) ||
        customer.email.toLowerCase().includes(needle),
    )
    .sort((a, b) => {
      const left = value(a);
      const right = value(b);
      if (left === right) return b.lastInquiryAt.localeCompare(a.lastInquiryAt);
      return left < right ? 1 : -1;
    });
}

/** Every tag in use, for the filter list. */
export function tagsInUse(customers: readonly AdminCustomerSummary[]): string[] {
  return [...new Set(customers.flatMap((customer) => customer.tags))].sort();
}
