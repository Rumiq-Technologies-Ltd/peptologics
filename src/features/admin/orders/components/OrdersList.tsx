"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { InboxIcon, MailWarningIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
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
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import { StatusTabs } from "@/features/admin/components/StatusTabs";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type AdminOrderSummary,
} from "@/features/admin/orders/types";
import {
  PERIOD_LABELS,
  PERIOD_MONTHS,
  buildOrdersHref,
  countByStatus,
  filterOrders,
  periodPhrase,
  typedOrderNumber,
  type OrdersQuery,
} from "@/features/admin/orders/utils/orderList";
import { cn } from "@/utils/cn";
import { formatCurrency } from "@/utils/formatCurrency";

interface OrdersListProps {
  /** Every order in the months the server read, newest first. */
  orders: AdminOrderSummary[];
  /** From the page address. */
  query: OrdersQuery;
}

const SEARCH_DELAY_MS = 300;
const COLUMNS = 6;

/**
 * The orders screen. The server reads whole months (newest first); the tabs, search and the
 * hidden switch filter those months here, and every choice is kept in the address.
 */
export function OrdersList({ orders, query }: OrdersListProps) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [search, setSearch] = useState(query.search);

  const latest = useRef(query);
  useEffect(() => {
    latest.current = query;
  }, [query]);

  const change = useCallback(
    (next: OrdersQuery): void => {
      startNavigation(() => router.replace(buildOrdersHref(next), { scroll: false }));
    },
    [router],
  );

  // Search waits for a pause in typing before it writes the address.
  useEffect(() => {
    if (search === latest.current.search) return;
    const timer = setTimeout(() => change({ ...latest.current, search }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search, change]);

  const visible = useMemo(() => filterOrders(orders, query), [orders, query]);
  const counts = useMemo(() => countByStatus(orders, query), [orders, query]);
  const typedNumber = typedOrderNumber(query.search);
  const filtered = query.status !== "all" || query.search.trim() !== "" || query.showHidden;

  return (
    <div>
      <PageHeader title="Orders" />

      <StatusTabs
        label="Order status"
        tabs={[
          {
            label: "All",
            count: counts.all,
            href: buildOrdersHref({ ...query, status: "all" }),
            active: query.status === "all",
          },
          ...ORDER_STATUSES.map((status) => ({
            label: ORDER_STATUS_LABELS[status],
            count: counts[status],
            href: buildOrdersHref({ ...query, status }),
            active: query.status === status,
          })),
        ]}
      />

      <FilterBar>
        <SearchInput
          label="Search orders"
          placeholder="Order number, name or email"
          value={search}
          onValueChange={setSearch}
        />
        <Select
          value={String(query.months)}
          onValueChange={(months) => change({ ...query, months: Number(months) })}
        >
          <SelectTrigger aria-label="Period" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIOD_MONTHS.map((months) => (
              <SelectItem key={months} value={String(months)}>
                {PERIOD_LABELS[months]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm font-medium">
          <Switch
            checked={query.showHidden}
            onCheckedChange={(showHidden) => change({ ...query, showHidden })}
          />
          Show hidden (test/spam)
        </label>
      </FilterBar>

      <p className="text-ink-700 mb-3 text-sm" aria-live="polite">
        Showing {visible.length} {visible.length === 1 ? "order" : "orders"} from{" "}
        {periodPhrase(query.months)}. Search covers this period.
        {typedNumber ? (
          <>
            {" "}
            <Link
              href={`/admin/orders/${typedNumber}`}
              className="text-brand-600 font-medium underline underline-offset-4"
            >
              Open order {typedNumber}
            </Link>{" "}
            (works for any month)
          </>
        ) : null}
      </p>

      <div className={cn(navigating && "opacity-70 transition-opacity")}>
        <DataTable className="min-w-[44rem]">
          <DataTableHeader>
            <DataTableHeadCell>Order</DataTableHeadCell>
            <DataTableHeadCell>Customer</DataTableHeadCell>
            <DataTableHeadCell align="right">Items</DataTableHeadCell>
            <DataTableHeadCell align="right">Total</DataTableHeadCell>
            <DataTableHeadCell>Status</DataTableHeadCell>
            <DataTableHeadCell>Received</DataTableHeadCell>
          </DataTableHeader>
          <DataTableBody>
            {visible.length === 0 ? (
              orders.length === 0 ? (
                <DataTableEmpty
                  columns={COLUMNS}
                  icon={InboxIcon}
                  title="No orders yet"
                  description="New inquiries appear here as soon as customers submit them. Try a longer period to look further back."
                />
              ) : (
                <DataTableEmpty
                  columns={COLUMNS}
                  icon={InboxIcon}
                  title="No orders match"
                  description="Try a different search, or clear the filters."
                  action={
                    filtered ? (
                      <Link
                        href={buildOrdersHref({
                          status: "all",
                          search: "",
                          showHidden: false,
                          months: query.months,
                        })}
                        className={buttonVariants({ variant: "outline" })}
                      >
                        Clear filters
                      </Link>
                    ) : undefined
                  }
                />
              )
            ) : (
              visible.map((order) => (
                <DataTableRow
                  key={order.id}
                  className={cn(order.deletedAt && "bg-ink-50/70 text-ink-600")}
                >
                  <DataTableCell mono className="whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-2">
                      <DataTableRowLink href={`/admin/orders/${order.orderNumber}`}>
                        {order.orderNumber}
                      </DataTableRowLink>
                      {order.deletedAt ? <StatusBadge domain="flag" status="hidden" /> : null}
                    </div>
                  </DataTableCell>
                  <DataTableCell label="Customer">
                    <div className="font-medium">{order.customerName}</div>
                    <div className="text-ink-600 text-xs">{order.email}</div>
                  </DataTableCell>
                  <DataTableCell label="Items" hideOnPhone align="right" mono>
                    {order.itemCount}
                  </DataTableCell>
                  <DataTableCell label="Total" align="right" mono>
                    {formatCurrency(order.totalCents)}
                  </DataTableCell>
                  <DataTableCell label="Status">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge domain="order" status={order.status} />
                      {order.emailProblem ? (
                        <span className="bg-warning-bg text-warning inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs leading-none font-medium whitespace-nowrap">
                          <MailWarningIcon aria-hidden="true" className="size-3" />
                          Email problem
                        </span>
                      ) : null}
                    </div>
                  </DataTableCell>
                  <DataTableCell label="Received" className="whitespace-nowrap">
                    <RelativeTime value={order.createdAt} />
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
