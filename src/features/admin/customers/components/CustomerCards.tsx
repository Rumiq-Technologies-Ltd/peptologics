import type { AdminCustomer, CustomerOrderRow } from "@/features/admin/customers/types";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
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
import { formatCurrencyExact } from "@/utils/formatCurrency";

const CARD = "border-ink-200 rounded-xl border bg-white p-5";
const HEADING = "admin-card-title";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-ink-600 text-sm">{label}</dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  );
}

/** Contact details as typed on the newest inquiry. Read-only: they come from the orders. */
export function CustomerDetailsCard({ customer }: { customer: AdminCustomer }) {
  const cityLine = [customer.city, customer.state, customer.zipCode].filter(Boolean).join(", ");

  return (
    <section className={CARD} aria-labelledby="customer-details">
      <h2 id="customer-details" className={HEADING}>
        Contact details
      </h2>
      <p className="text-ink-600 mt-1 text-xs">
        From the newest inquiry. Each order keeps its own copy.
      </p>
      <dl className="divide-ink-100 mt-2 divide-y">
        <Row label="Email">
          <a
            className="text-brand-600 font-medium hover:underline"
            href={`mailto:${customer.email}`}
          >
            {customer.email}
          </a>
        </Row>
        <Row label="Phone">
          <a
            className="text-brand-600 font-medium hover:underline"
            href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}
          >
            {customer.phone}
          </a>
        </Row>
        <Row label="Latest address">
          <address className="not-italic">
            {customer.address}
            {customer.apartment ? <br /> : null}
            {customer.apartment}
            <br />
            {cityLine}
            <br />
            {customer.country}
          </address>
        </Row>
        <Row label="Last inquiry">
          <LocalTime value={customer.lastInquiryAt} />
        </Row>
      </dl>
    </section>
  );
}

/** Both totals. Orders hidden as test or spam count in neither. */
export function CustomerTotalsCard({ customer }: { customer: AdminCustomer }) {
  return (
    <section className={CARD} aria-labelledby="customer-totals">
      <h2 id="customer-totals" className={HEADING}>
        Totals
      </h2>
      <dl className="mt-3 space-y-3 text-sm">
        <div>
          <dt className="text-ink-600">Inquired</dt>
          <dd className="admin-data text-ink-950 text-xl font-semibold">
            {formatCurrencyExact(customer.inquiredCents)}
          </dd>
          <dd className="text-ink-700">
            {customer.inquiryCount} {customer.inquiryCount === 1 ? "inquiry" : "inquiries"}
          </dd>
        </div>
        <div>
          <dt className="text-ink-600">Completed</dt>
          <dd className="admin-data text-ink-950 text-xl font-semibold">
            {formatCurrencyExact(customer.completedCents)}
          </dd>
          <dd className="text-ink-700">
            {customer.completedCount} {customer.completedCount === 1 ? "order" : "orders"}
          </dd>
        </div>
      </dl>
      <p className="text-ink-600 mt-3 text-xs">
        Estimated totals. Hidden (test or spam) orders are left out of both.
      </p>
    </section>
  );
}

/** Every order of the customer, newest first; the whole row opens the order. */
export function CustomerOrdersCard({ orders }: { orders: CustomerOrderRow[] }) {
  return (
    <section aria-labelledby="customer-orders" className="space-y-3">
      <h2 id="customer-orders" className={HEADING}>
        Orders
      </h2>
      <DataTable className="min-w-[30rem]">
        <DataTableHeader>
          <DataTableHeadCell>Order</DataTableHeadCell>
          <DataTableHeadCell>Date</DataTableHeadCell>
          <DataTableHeadCell>Status</DataTableHeadCell>
          <DataTableHeadCell align="right">Total</DataTableHeadCell>
        </DataTableHeader>
        <DataTableBody>
          {orders.length === 0 ? (
            <DataTableEmpty columns={4} title="No orders" />
          ) : (
            orders.map((order) => (
              <DataTableRow key={order.orderId}>
                <DataTableCell mono>
                  <DataTableRowLink href={`/admin/orders/${order.orderNumber}`}>
                    {order.orderNumber}
                  </DataTableRowLink>
                </DataTableCell>
                <DataTableCell label="Date" className="text-ink-700">
                  <LocalTime value={order.createdAt} />
                </DataTableCell>
                <DataTableCell label="Status">
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <StatusBadge domain="order" status={order.status} />
                    {order.hidden ? <StatusBadge domain="flag" status="hidden" /> : null}
                  </span>
                </DataTableCell>
                <DataTableCell label="Total" align="right" mono>
                  {formatCurrencyExact(order.totalCents)}
                </DataTableCell>
              </DataTableRow>
            ))
          )}
        </DataTableBody>
      </DataTable>
    </section>
  );
}
