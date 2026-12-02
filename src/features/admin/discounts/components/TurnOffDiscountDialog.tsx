"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import { discountTitle } from "@/features/admin/discounts/utils/discountDisplay";

/**
 * The confirm step before a discount is turned off, as on the Staff screen. Turning it back on
 * stays a single click: it is easy to undo and never surprises a customer.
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
    <Dialog open={discount !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Turn off {discount ? discountTitle(discount) : ""}?</DialogTitle>
          <DialogDescription>
            Customers can no longer use it. You can turn it back on at any time.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={onConfirm}>
            Turn off
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
