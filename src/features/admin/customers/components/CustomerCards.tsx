import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { AdminCustomer, CustomerOrderRow } from "@/features/admin/customers/types";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { OrderStatusBadge } from "@/features/admin/orders/components/OrderStatusBadge";
import { formatCurrencyExact } from "@/utils/formatCurrency";

const CARD = "border-ink-200 rounded-lg border bg-white p-5";
const HEADING = "text-ink-950 text-base font-semibold";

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
            className="text-primary underline underline-offset-4"
            href={`mailto:${customer.email}`}
          >
            {customer.email}
          </a>
        </Row>
        <Row label="Phone">
          <a
            className="text-primary underline underline-offset-4"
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
          <dd className="text-ink-950 text-xl font-bold">
            {formatCurrencyExact(customer.inquiredCents)}
          </dd>
          <dd className="text-ink-700">
            {customer.inquiryCount} {customer.inquiryCount === 1 ? "inquiry" : "inquiries"}
          </dd>
        </div>
        <div>
          <dt className="text-ink-600">Completed</dt>
          <dd className="text-ink-950 text-xl font-bold">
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

/** Every order of the customer, newest first, each linking to its page. */
export function CustomerOrdersCard({ orders }: { orders: CustomerOrderRow[] }) {
  return (
    <section className={CARD} aria-labelledby="customer-orders">
      <h2 id="customer-orders" className={HEADING}>
        Orders
      </h2>
      {orders.length === 0 ? (
        <p className="text-ink-600 mt-3 text-sm">No orders.</p>
      ) : (
        <div
          role="region"
          aria-label="Customer orders table"
          tabIndex={0}
          className="mt-2 overflow-x-auto"
        >
          <table className="w-full text-left text-sm">
            <thead className="text-ink-700">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Order
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Date
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Status
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-ink-100 divide-y">
              {orders.map((order) => (
                <tr key={order.orderId}>
                  <td className="py-2 pr-4">
                    <Link
                      href={`/admin/orders/${order.orderNumber}`}
                      className="text-primary font-medium underline underline-offset-4"
                    >
                      {order.orderNumber}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">
                    <LocalTime value={order.createdAt} />
                  </td>
                  <td className="py-2 pr-4">
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <OrderStatusBadge status={order.status} />
                      {order.hidden ? <Badge variant="outline">Hidden</Badge> : null}
                    </span>
                  </td>
                  <td className="py-2 text-right">{formatCurrencyExact(order.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
