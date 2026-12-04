"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { UsersIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
  DataTableRowLink,
} from "@/features/admin/components/DataTable";
import { FilterBar } from "@/features/admin/components/FilterBar";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { RelativeTime } from "@/features/admin/components/RelativeTime";
import { SearchInput } from "@/features/admin/components/SearchInput";
import {
  CUSTOMER_SORT_LABELS,
  CUSTOMER_SORTS,
  type AdminCustomerSummary,
  type CustomerListQuery,
  type CustomerSort,
} from "@/features/admin/customers/types";
import { customerQueryString } from "@/features/admin/customers/utils/customerList";
import { cn } from "@/utils/cn";
import { formatCurrencyExact } from "@/utils/formatCurrency";

import { ExportCustomersButton } from "./ExportCustomersButton";

interface CustomersListProps {
  customers: AdminCustomerSummary[];
  tags: string[];
  query: CustomerListQuery;
  /** Export is Owner only: an Editor never sees the button. */
  canExport: boolean;
}

const SEARCH_DELAY_MS = 300;
const COLUMNS = 6;
/** Radix Select cannot hold an empty value, so "every tag" has a word of its own. */
const ALL_TAGS = "all";

export function customersHref(query: CustomerListQuery): string {
  const search = customerQueryString(query);
  return search ? `/admin/customers?${search}` : "/admin/customers";
}

const isFiltered = (query: CustomerListQuery): boolean =>
  query.search !== "" || query.tag !== "" || query.includeHiddenOnly;

/**
 * The customers list. One toolbar: every change (typing, choosing, switching) writes the address
 * and the server reads the list again, so there is no Apply button. The export repeats exactly
 * what is on screen.
 */
export function CustomersList({ customers, tags, query, canExport }: CustomersListProps) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [typed, setTyped] = useState(query.search);
  const latest = useRef(query);
  useEffect(() => {
    latest.current = query;
  }, [query]);

  const navigate = useCallback(
    (next: CustomerListQuery): void => {
      startNavigation(() => router.replace(customersHref(next), { scroll: false }));
    },
    [router],
  );

  // Search waits for a pause in typing before it writes the address.
  useEffect(() => {
    if (typed === latest.current.search) return;
    const timer = setTimeout(
      () => navigate({ ...latest.current, search: typed.trim() }),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [typed, navigate]);

  const filtered = isFiltered(query);
  const exportFilter = {
    q: query.search || undefined,
    sort: query.sort,
    tag: query.tag || undefined,
    hidden: query.includeHiddenOnly ? "1" : undefined,
  };

  return (
    <div>
      <PageHeader
        title="Customers"
        description="One customer per email address, built from inquiries. Totals count only visible orders: “inquired” is every inquiry, “completed” is orders marked completed."
        actions={
          canExport ? (
            <ExportCustomersButton filter={exportFilter} count={customers.length} />
          ) : null
        }
      />

      <FilterBar>
        <SearchInput
          label="Search by name or email"
          placeholder="Search name or email"
          value={typed}
          onValueChange={setTyped}
        />
        <Select
          value={query.sort}
          onValueChange={(sort) => navigate({ ...query, sort: sort as CustomerSort })}
        >
          <SelectTrigger aria-label="Sort by" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CUSTOMER_SORTS.map((sort) => (
              <SelectItem key={sort} value={sort}>
                Sort: {CUSTOMER_SORT_LABELS[sort]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={query.tag || ALL_TAGS}
          onValueChange={(tag) => navigate({ ...query, tag: tag === ALL_TAGS ? "" : tag })}
        >
          <SelectTrigger aria-label="Tag" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_TAGS}>All tags</SelectItem>
            {tags.map((tag) => (
              <SelectItem key={tag} value={tag}>
                {tag}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Switch
            id="customers-hidden"
            checked={query.includeHiddenOnly}
            onCheckedChange={(checked) => navigate({ ...query, includeHiddenOnly: checked })}
          />
          <Label htmlFor="customers-hidden">Include customers with only hidden orders</Label>
        </div>
      </FilterBar>

      <div className={cn(navigating && "opacity-70 transition-opacity")}>
        <DataTable className="min-w-[48rem]">
          <DataTableHeader>
            <DataTableHeadCell>Customer</DataTableHeadCell>
            <DataTableHeadCell>Location</DataTableHeadCell>
            <DataTableHeadCell align="right">Inquiries</DataTableHeadCell>
            <DataTableHeadCell align="right">Inquired total</DataTableHeadCell>
            <DataTableHeadCell align="right">Completed</DataTableHeadCell>
            <DataTableHeadCell>Last inquiry</DataTableHeadCell>
          </DataTableHeader>
          <DataTableBody>
            {customers.length === 0 ? (
              <DataTableEmpty
                columns={COLUMNS}
                icon={UsersIcon}
                title={filtered ? "No customers match" : "No customers yet"}
                description={
                  filtered
                    ? "Try a different search, or clear the filters."
                    : "A customer appears here as soon as someone submits an inquiry."
                }
                action={
                  filtered ? (
                    <Link
                      href="/admin/customers"
                      className={buttonVariants({ variant: "outline" })}
                    >
                      Clear filters
                    </Link>
                  ) : null
                }
              />
            ) : (
              customers.map((customer) => (
                <DataTableRow key={customer.id}>
                  <DataTableCell>
                    <DataTableRowLink href={`/admin/customers/${customer.id}`}>
                      {customer.name}
                    </DataTableRowLink>
                    <div className="text-ink-600 text-xs break-all">{customer.email}</div>
                    {customer.tags.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {customer.tags.map((tag) => (
                          <Badge key={tag} variant="secondary">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </DataTableCell>
                  <DataTableCell label="Location" hideOnPhone className="text-ink-700">
                    {[customer.city, customer.state].filter(Boolean).join(", ") || "—"}
                  </DataTableCell>
                  <DataTableCell label="Inquiries" hideOnPhone align="right" mono>
                    {customer.inquiryCount}
                  </DataTableCell>
                  <DataTableCell label="Inquired total" align="right" mono>
                    {formatCurrencyExact(customer.inquiredCents)}
                  </DataTableCell>
                  <DataTableCell label="Completed" align="right" mono>
                    {customer.completedCount} · {formatCurrencyExact(customer.completedCents)}
                  </DataTableCell>
                  <DataTableCell label="Last inquiry" className="text-ink-700 whitespace-nowrap">
                    <RelativeTime value={customer.lastInquiryAt} />
                  </DataTableCell>
                </DataTableRow>
              ))
            )}
          </DataTableBody>
        </DataTable>
      </div>
    </div>
  );
}
