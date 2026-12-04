"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { EyeOffIcon } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/features/admin/components/ConfirmDialog";
import { PageHeader } from "@/features/admin/components/PageHeader";
import {
  RowActionsButton,
  RowActionsLink,
  RowActionsMenu,
} from "@/features/admin/components/RowActionsMenu";
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import { useReversibleAction } from "@/features/admin/hooks/useReversibleAction";
import { notify } from "@/features/admin/utils/notify";
import type { OrderActionResult } from "@/features/admin/orders/actions/actionResult";
import {
  changeOrderStatusAction,
  hideOrderAction,
  restoreOrderAction,
} from "@/features/admin/orders/actions/orderActions";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type AdminOrder,
  type OrderStatus,
} from "@/features/admin/orders/types";

import { LocalTime } from "./LocalTime";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

/**
 * The order page's header: number, status, received time, the status control and the "…" menu,
 * plus the banner on a hidden order.
 *
 * Status saves on selection (D41: any status to any status, no email goes out, so it is fully
 * reversible). The lock version moves after every save, so it lives in a ref that each answer
 * updates: an Undo that runs after a refresh still sends the latest one. A stale version is not
 * retried or undone; the person is told and offered Reload.
 */
export function OrderHeader({ order }: { order: AdminOrder }) {
  const router = useRouter();
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [seenVersion, setSeenVersion] = useState(order.version);
  const versionRef = useRef(order.version);
  const [conflict, setConflict] = useState<string | null>(null);
  const [hideOpen, setHideOpen] = useState(false);
  const [visibilityPending, startVisibility] = useTransition();
  const hidden = order.deletedAt !== null;

  // A refreshed page brings the saved copy: show it.
  if (order.version !== seenVersion) {
    setSeenVersion(order.version);
    setStatus(order.status);
  }
  useEffect(() => {
    versionRef.current = order.version;
  }, [order.version]);

  /** Records the new lock version and refreshes; reports a stale save instead of hiding it. */
  function settle(result: OrderActionResult): { success: boolean; message?: string } {
    if (result.success) {
      if (result.order) versionRef.current = result.order.version;
      setConflict(null);
      router.refresh();
      return { success: true };
    }
    if (result.code === "VERSION_CONFLICT") setConflict(result.message);
    return { success: false, message: result.message };
  }

  const statusChange = useReversibleAction<OrderStatus>({
    run: async (value) =>
      settle(await changeOrderStatusAction(order.id, versionRef.current, value)),
    apply: setStatus,
    successMessage: (next) =>
      `${order.orderNumber}: status changed to ${ORDER_STATUS_LABELS[next]}.`,
  });

  function hideOrRestore(): void {
    startVisibility(async () => {
      const result = hidden
        ? await restoreOrderAction(order.id, versionRef.current)
        : await hideOrderAction(order.id, versionRef.current);
      setHideOpen(false);
      const settled = settle(result);
      if (settled.success) {
        notify.success(
          hidden ? `${order.orderNumber} restored.` : `${order.orderNumber} hidden as test / spam.`,
        );
      } else {
        notify.error(settled.message ?? "Could not save that change. Please try again.");
      }
    });
  }

  async function copyOrderNumber(): Promise<void> {
    try {
      await navigator.clipboard.writeText(order.orderNumber);
      notify.success("Order number copied.");
    } catch {
      notify.error("Could not copy. Select the order number and copy it instead.");
    }
  }

  return (
    <>
      {hidden ? (
        <Alert tone="warning" className="mb-4 items-center justify-between gap-4">
          <p className="flex items-center gap-2">
            <EyeOffIcon aria-hidden="true" className="size-4 shrink-0" />
            <span>
              <strong>Hidden as test / spam.</strong> It is left out of the orders list unless “Show
              hidden” is on. Nothing is deleted.
            </span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={hideOrRestore}
            disabled={visibilityPending}
          >
            <PendingLabel pending={visibilityPending} idle="Restore" busy="Restoring…" />
          </Button>
        </Alert>
      ) : null}

      <PageHeader
        title={order.orderNumber}
        titleMono
        titleSuffix={<StatusBadge domain="order" status={status} />}
        back={{ label: "All orders", href: "/admin/orders" }}
        description={
          <>
            Received <LocalTime value={order.createdAt} />
          </>
        }
        actions={
          <>
            <Select
              value={status}
              onValueChange={(next) => void statusChange.execute(next as OrderStatus, status)}
              disabled={statusChange.pending}
            >
              <SelectTrigger aria-label="Order status" className="w-44">
                <span className="text-ink-600">Status:</span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {ORDER_STATUSES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {ORDER_STATUS_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <RowActionsMenu label={`Actions for ${order.orderNumber}`}>
              {order.customerId ? (
                <RowActionsLink href={`/admin/customers/${order.customerId}`}>
                  Open customer
                </RowActionsLink>
              ) : null}
              <RowActionsButton onSelect={() => void copyOrderNumber()}>
                Copy order number
              </RowActionsButton>
              {hidden ? null : (
                <RowActionsButton onSelect={() => setHideOpen(true)}>
                  Mark as test / spam…
                </RowActionsButton>
              )}
            </RowActionsMenu>
          </>
        }
      />

      {conflict ? (
        <Alert tone="warning" role="alert" className="mb-4 items-center justify-between gap-4">
          <p>{conflict}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setConflict(null);
              router.refresh();
            }}
          >
            Reload
          </Button>
        </Alert>
      ) : null}

      <ConfirmDialog
        open={hideOpen}
        onOpenChange={(next) => !visibilityPending && setHideOpen(next)}
        title={`Hide ${order.orderNumber} as test or spam?`}
        description="It will leave the orders list unless “Show hidden” is on. Nothing is deleted, and you can restore it at any time."
        confirmLabel="Hide order"
        busy={visibilityPending}
        onConfirm={hideOrRestore}
      />
    </>
  );
}
