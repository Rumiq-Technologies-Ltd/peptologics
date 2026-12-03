"use client";

import { ConfirmDialog } from "@/features/admin/components/ConfirmDialog";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import { discountTitle } from "@/features/admin/discounts/utils/discountDisplay";

/**
 * The confirm step before a discount is turned off: customers can no longer use it straight
 * away. Neutral, not red, because it can be turned back on at any time (D51).
 */
interface TurnOffDiscountDialogProps {
  /** The discount being turned off, or null when the dialog is closed. */
  discount: AdminDiscount | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function TurnOffDiscountDialog({
  discount,
  busy,
  onCancel,
  onConfirm,
}: TurnOffDiscountDialogProps) {
  return (
    <ConfirmDialog
      open={discount !== null}
      onOpenChange={(open) => !open && onCancel()}
      title={`Turn off ${discount ? discountTitle(discount) : ""}?`}
      description="Customers can no longer use it, straight away. You can turn it back on at any time."
      confirmLabel="Turn off"
      busy={busy}
      onConfirm={onConfirm}
    />
  );
}
