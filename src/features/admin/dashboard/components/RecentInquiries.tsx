import Link from "next/link";
import { InboxIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { RelativeTime } from "@/features/admin/components/RelativeTime";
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
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import type { AdminOrderSummary } from "@/features/admin/orders/types";
import { formatCurrency } from "@/utils/formatCurrency";

/** The newest orders. Each row opens the order; the order number is the real link. */
export function RecentInquiries({ orders }: { orders: AdminOrderSummary[] | null }) {
  return (
    <section aria-labelledby="recent-inquiries" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent-inquiries" className="admin-section-title">
          Recent inquiries
        </h2>
        <Link href="/admin/orders" className="text-brand-600 text-sm font-medium hover:underline">
          View all orders
        </Link>
      </div>
      {orders === null ? (
        <Card>
          <CardContent>
            <p className="text-ink-600 text-sm">The recent inquiries are unavailable right now.</p>
          </CardContent>
        </Card>
      ) : (
        <DataTable>
          <DataTableHeader>
            <DataTableHeadCell>Order</DataTableHeadCell>
            <DataTableHeadCell>Customer</DataTableHeadCell>
            <DataTableHeadCell align="right">Total</DataTableHeadCell>
            <DataTableHeadCell>Status</DataTableHeadCell>
            <DataTableHeadCell>Received</DataTableHeadCell>
          </DataTableHeader>
          <DataTableBody>
            {orders.length === 0 ? (
              <DataTableEmpty
                columns={5}
                icon={InboxIcon}
                title="No inquiries yet"
                description="New inquiries from the website appear here."
              />
            ) : (
              orders.map((order) => (
                <DataTableRow key={order.id}>
                  <DataTableCell mono className="whitespace-nowrap">
                    <DataTableRowLink
                      href={`/admin/orders/${encodeURIComponent(order.orderNumber)}`}
                    >
                      {order.orderNumber}
                    </DataTableRowLink>
                  </DataTableCell>
                  <DataTableCell label="Customer">{order.customerName}</DataTableCell>
                  <DataTableCell label="Total" align="right" mono>
                    {formatCurrency(order.totalCents)}
                  </DataTableCell>
                  <DataTableCell label="Status">
                    <StatusBadge domain="order" status={order.status} />
                  </DataTableCell>
                  <DataTableCell label="Received" className="text-ink-600 whitespace-nowrap">
                    <RelativeTime value={order.createdAt} />
                  </DataTableCell>
                </DataTableRow>
              ))
            )}
          </DataTableBody>
        </DataTable>
      )}
    </section>
  );
}
