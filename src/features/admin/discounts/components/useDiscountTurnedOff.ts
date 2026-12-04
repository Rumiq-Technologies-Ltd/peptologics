"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { setDiscountTurnedOffAction } from "@/features/admin/discounts/actions/discountActions";
import type { DiscountActionResult } from "@/features/admin/discounts/actions/actionResult";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import { notify } from "@/features/admin/utils/notify";

/**
 * Turn off / turn back on for one discount, shared by the list and the form. Turning off asks
 * first (`confirming`); turning back on is one click. The toast shows only after the server
 * confirms, and a version conflict refreshes so the screen shows what is saved.
 */
export function useDiscountTurnedOff(onSaved?: (discount: AdminDiscount) => void): {
  confirming: AdminDiscount | null;
  pending: boolean;
  request: (discount: AdminDiscount) => void;
  cancel: () => void;
  confirm: () => void;
} {
  const router = useRouter();
  const [confirming, setConfirming] = useState<AdminDiscount | null>(null);
  const [pending, startTransition] = useTransition();

  function run(discount: AdminDiscount): void {
    startTransition(async () => {
      const result: DiscountActionResult = await setDiscountTurnedOffAction(
        discount.id,
        discount.version,
        !discount.turnedOff,
      );
      setConfirming(null);
      if (result.success) {
        notify.success(result.message);
        if (result.discount) onSaved?.(result.discount);
        router.refresh();
      } else {
        notify.error(result.message);
        if (result.code === "VERSION_CONFLICT") router.refresh();
      }
    });
  }

  return {
    confirming,
    pending,
    request: (discount) => (discount.turnedOff ? run(discount) : setConfirming(discount)),
    cancel: () => setConfirming(null),
    confirm: () => confirming && run(confirming),
  };
}
