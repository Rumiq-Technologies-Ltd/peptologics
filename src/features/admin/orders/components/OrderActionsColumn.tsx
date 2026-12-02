import { OrderNotes } from "@/features/admin/orders/components/OrderNotes";
import { OrderStatusChanger } from "@/features/admin/orders/components/OrderStatusChanger";
import { OrderVisibilityControl } from "@/features/admin/orders/components/OrderVisibilityControl";
import type { AdminOrder, AdminOrderNote } from "@/features/admin/orders/types";

interface OrderActionsColumnProps {
  order: AdminOrder;
  notes: AdminOrderNote[];
}

/**
 * The order page's right-hand column: status, staff notes, hide/restore.
 *
 * A new lock version remounts the status and visibility controls so each starts from what is
 * saved. Their keys MUST differ: two siblings with the same key make React keep or duplicate one
 * of them when the version changes, which showed the status card twice after a save.
 */
export function OrderActionsColumn({ order, notes }: OrderActionsColumnProps) {
  const lock = `${order.id}-${order.version}`;

  return (
    <div className="space-y-6">
      <OrderStatusChanger
        key={`status-${lock}`}
        orderId={order.id}
        version={order.version}
        status={order.status}
      />
      <OrderNotes orderId={order.id} notes={notes} />
      <OrderVisibilityControl
        key={`visibility-${lock}`}
        orderId={order.id}
        orderNumber={order.orderNumber}
        version={order.version}
        hidden={order.deletedAt !== null}
      />
    </div>
  );
}
