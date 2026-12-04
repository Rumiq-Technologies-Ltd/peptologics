import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { OrderHeader } from "@/features/admin/orders/components/OrderHeader";
import { OrderNotes } from "@/features/admin/orders/components/OrderNotes";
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
      <OrderHeader order={order} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <OrderCustomerCard order={order} />
          <OrderLinesCard order={order} lines={lines} />
          <OrderEmailCard notifications={notifications} />
        </div>
        <OrderNotes orderId={order.id} notes={notes} />
      </div>
    </AdminPage>
  );
}
