"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CalculatorIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/features/admin/components/ConfirmDialog";
import { RowActionsButton, RowActionsMenu } from "@/features/admin/components/RowActionsMenu";
import {
  eraseCustomerAction,
  recalculateCustomerAction,
} from "@/features/admin/customers/actions/customerActions";
import { notify } from "@/features/admin/utils/notify";

/** The "…" menu in a customer's header. Owner only: the page renders it only for the Owner. */
export function CustomerHeaderMenu({ customerId }: { customerId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function recalculate(): void {
    startTransition(async () => {
      const result = await recalculateCustomerAction(customerId);
      if (result.success) {
        notify.success(result.message);
        router.refresh();
      } else {
        notify.error(result.message);
      }
    });
  }

  return (
    <RowActionsMenu label="More actions">
      <RowActionsButton disabled={pending} onSelect={recalculate}>
        <CalculatorIcon aria-hidden="true" /> Recalculate totals
      </RowActionsButton>
    </RowActionsMenu>
  );
}

interface CustomerDangerZoneProps {
  customerId: string;
  /** Named in the confirm step, so the Owner knows exactly who is being erased. */
  customerName: string;
  /** Typed to enable the red button. */
  customerEmail: string;
  orderCount: number;
}

export const ERASED_MESSAGE = "Personal data erased.";

/**
 * Erase personal data, on request. The one irreversible action in the admin, so it is the only
 * red thing here: a red-bordered card at the bottom of the page, and a dialog that makes the Owner
 * type the customer's email before the red button works. Owner only; the server refuses anyone
 * else regardless.
 */
export function CustomerDangerZone({
  customerId,
  customerName,
  customerEmail,
  orderCount,
}: CustomerDangerZoneProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function erase(): void {
    startTransition(async () => {
      const result = await eraseCustomerAction(customerId);
      if (result.success) {
        setOpen(false);
        notify.success(ERASED_MESSAGE);
        router.push("/admin/customers");
        router.refresh();
      } else {
        setOpen(false);
        notify.error(result.message);
      }
    });
  }

  return (
    <section
      aria-labelledby="customer-danger-zone"
      className="border-danger/40 rounded-xl border bg-white p-5"
    >
      <h2 id="customer-danger-zone" className="text-danger text-base font-semibold">
        Danger zone
      </h2>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <p className="text-ink-700 max-w-xl text-sm">
          Erase this person&apos;s personal data on request. Their orders, items and totals stay.
          This cannot be undone.
        </p>
        <Button variant="destructive" onClick={() => setOpen(true)} disabled={pending}>
          Erase personal data…
        </Button>
      </div>

      <ConfirmDialog
        open={open}
        onOpenChange={(next) => !pending && setOpen(next)}
        tone="danger"
        title={`Erase ${customerName}?`}
        description={
          <>
            This cannot be undone. The name, email ({customerEmail}), phone, address and the
            customer&apos;s own inquiry note are replaced with “[erased]” on all{" "}
            {orderCount === 1 ? "1 order" : `${orderCount} orders`} and removed from the customer
            record. Order numbers, items and totals are kept.
            <span className="mt-3 block">
              <span className="block">
                • Staff notes on those orders are kept: check them for personal details first.
              </span>
              <span className="block">• Also delete their emails from the company inbox.</span>
              <span className="block">• Database backups keep data for up to 35 days.</span>
            </span>
          </>
        }
        confirmText={customerEmail}
        confirmLabel="Erase permanently"
        busy={pending}
        onConfirm={erase}
      />
    </section>
  );
}
