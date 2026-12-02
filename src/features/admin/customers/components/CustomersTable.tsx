import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import {
  CUSTOMER_SORT_LABELS,
  CUSTOMER_SORTS,
  type AdminCustomerSummary,
  type CustomerListQuery,
} from "@/features/admin/customers/types";
import { DEFAULT_CUSTOMER_QUERY } from "@/features/admin/customers/utils/customerList";
import { formatCurrencyExact } from "@/utils/formatCurrency";

import { ExportCustomersButton } from "./ExportCustomersButton";

interface CustomersTableProps {
  customers: AdminCustomerSummary[];
  tags: string[];
  query: CustomerListQuery;
  /** Export is Owner only: an Editor never sees the button. */
  canExport: boolean;
}

const SELECT_CLASS =
  "border-input bg-background h-9 rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:ring-ring outline-none";

const FILTERED = (query: CustomerListQuery): boolean =>
  query.search !== "" || query.tag !== "" || query.includeHiddenOnly;

/**
 * The customers list. The filter is a plain GET form, so the address bar holds it and the export
 * can repeat exactly what is on screen. One Query reads every customer; search, sort and tag
 * filter happen on the server.
 */
export function CustomersTable({ customers, tags, query, canExport }: CustomersTableProps) {
  const exportFilter = {
    q: query.search || undefined,
    sort: query.sort,
    tag: query.tag || undefined,
    hidden: query.includeHiddenOnly ? "1" : undefined,
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-ink-950 text-2xl font-bold">Customers</h1>
        {canExport ? (
          <ExportCustomersButton filter={exportFilter} count={customers.length} />
        ) : null}
      </div>
      <p className="text-ink-700 mt-2 text-sm">
        One customer per email address, built from inquiries. Totals count only visible orders:
        “inquired” is every inquiry, “completed” is orders marked completed.
      </p>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-medium">
          Search
          <Input
            type="search"
            name="q"
            className="bg-white dark:bg-white"
            defaultValue={query.search}
            placeholder="Name or email"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Sort by
          <select name="sort" className={SELECT_CLASS} defaultValue={query.sort}>
            {CUSTOMER_SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {CUSTOMER_SORT_LABELS[sort]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Tag
          <select name="tag" className={SELECT_CLASS} defaultValue={query.tag}>
            <option value="">All</option>
            {tags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </label>
        <label className="flex h-9 items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="hidden"
            value="1"
            className="size-4"
            defaultChecked={query.includeHiddenOnly}
          />
          Show customers with only hidden orders
        </label>
        <button type="submit" className={buttonVariants()}>
          Apply
        </button>
        {FILTERED(query) || query.sort !== DEFAULT_CUSTOMER_QUERY.sort ? (
          <Link href="/admin/customers" className={buttonVariants({ variant: "outline" })}>
            Clear
          </Link>
        ) : null}
      </form>

      {customers.length === 0 ? (
        <div className="border-ink-200 mt-4 rounded-lg border bg-white p-8 text-center">
          <p className="text-ink-950 font-medium">
            {FILTERED(query) ? "No customers match." : "No customers yet."}
          </p>
          <p className="text-ink-700 mt-1 text-sm">
            {FILTERED(query)
              ? "Try a different search, or clear the filters."
              : "A customer appears here as soon as someone submits an inquiry."}
          </p>
        </div>
      ) : (
        <div
          role="region"
          aria-label="Customers table"
          tabIndex={0}
          className="border-ink-200 mt-4 overflow-x-auto rounded-lg border bg-white"
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              {customers.length} {customers.length === 1 ? "customer" : "customers"}
            </caption>
            <thead className="bg-ink-50 text-ink-700">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Customer
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Location
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Inquiries
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Inquired total
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Completed
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Last inquiry
                </th>
              </tr>
            </thead>
            <tbody className="divide-ink-100 divide-y">
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/customers/${customer.id}`}
                      className="text-primary font-medium underline underline-offset-4"
                    >
                      {customer.name}
                    </Link>
                    <div className="text-ink-600 break-all">{customer.email}</div>
                    {customer.tags.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {customer.tags.map((tag) => (
                          <Badge key={tag} variant="outline">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    {[customer.city, customer.state].filter(Boolean).join(", ")}
                  </td>
                  <td className="px-4 py-3 text-right">{customer.inquiryCount}</td>
                  <td className="px-4 py-3 text-right">
                    {formatCurrencyExact(customer.inquiredCents)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {customer.completedCount} · {formatCurrencyExact(customer.completedCents)}
                  </td>
                  <td className="px-4 py-3">
                    <LocalTime value={customer.lastInquiryAt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
