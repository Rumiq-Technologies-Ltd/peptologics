import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { OrderActionsColumn } from "@/features/admin/orders/components/OrderActionsColumn";
import { OrderStatusBadge } from "@/features/admin/orders/components/OrderStatusBadge";
import {
  OrderCustomerCard,
  OrderEmailCard,
  OrderLinesCard,
} from "@/features/admin/orders/components/OrderSummaryCards";
import { getOrderAdmin } from "@/features/admin/orders/services/container.server";
import { ORDER_NUMBER_PATTERN } from "@/features/admin/orders/validation/order.schema";
import { recordAudit } from "@/features/admin/services/audit.service";
import { requestId, requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";

export const metadata: Metadata = { title: "Order" };

export default async function AdminOrderPage(props: PageProps<"/admin/orders/[orderNumber]">) {
  const session = await requireAdmin({ role: "editor" });

  const { orderNumber } = await props.params;
  if (!ORDER_NUMBER_PATTERN.test(orderNumber)) notFound();

  const detail = await getOrderAdmin().getDetail(orderNumber);
  if (!detail) notFound();

  // This page shows personal data, so each visit is logged: who, and which order number.
  await recordAudit({
    actorEmail: session.email,
    actorRole: session.role,
    action: "order_viewed",
    target: orderNumber,
    requestId: await requestId(),
  });

  const { order, lines, notifications, notes } = detail;

  return (
    <AdminPage width="list">
      <PageHeader
        title={order.orderNumber}
        back={{ label: "All orders", href: "/admin/orders" }}
        description={
          <>
            Received <LocalTime value={order.createdAt} />
          </>
        }
        actions={
          <>
            <OrderStatusBadge status={order.status} />
            {order.deletedAt ? <Badge variant="outline">Hidden as test / spam</Badge> : null}
          </>
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <OrderCustomerCard order={order} />
          <OrderLinesCard order={order} lines={lines} />
          <OrderEmailCard notifications={notifications} />
        </div>
        <OrderActionsColumn order={order} notes={notes} />
      </div>
    </AdminPage>
  );
}
