"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  eraseCustomerAction,
  recalculateCustomerAction,
} from "@/features/admin/customers/actions/customerActions";
import { cn } from "@/utils/cn";

interface CustomerOwnerToolsProps {
  customerId: string;
  /** Named in the confirm step, so the Owner knows exactly who is being erased. */
  customerName: string;
  customerEmail: string;
  orderCount: number;
}

/**
 * The Owner-only tools on a customer: recalculate the totals, and erase their personal data on
 * request. The page renders this only for the Owner; the server refuses anyone else regardless.
 */
export function CustomerOwnerTools({
  customerId,
  customerName,
  customerEmail,
  orderCount,
}: CustomerOwnerToolsProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function recalculate(): void {
    setMessage(null);
    startTransition(async () => {
      const result = await recalculateCustomerAction(customerId);
      setMessage({ ok: result.success, text: result.message });
      if (result.success) router.refresh();
    });
  }

  function erase(): void {
    startTransition(async () => {
      const result = await eraseCustomerAction(customerId);
      setOpen(false);
      if (result.success) {
        router.push("/admin/customers");
        router.refresh();
      } else {
        setMessage({ ok: false, text: result.message });
      }
    });
  }

  return (
    <section
      className="border-ink-200 rounded-lg border bg-white p-5"
      aria-labelledby="customer-owner-tools"
    >
      <h2 id="customer-owner-tools" className="text-ink-950 text-base font-semibold">
        Owner tools
      </h2>
      <div className="mt-3 space-y-4">
        <div>
          <p className="text-ink-700 text-sm">
            Totals out of step with the orders? Rebuild them from the orders themselves.
          </p>
          <Button className="mt-2" variant="outline" onClick={recalculate} disabled={pending}>
            Recalculate totals
          </Button>
        </div>
        <div>
          <p className="text-ink-700 text-sm">
            Erase this person&apos;s personal data on request. Their orders, items and totals stay.
          </p>
          <Button
            className="mt-2"
            variant="destructive"
            onClick={() => setOpen(true)}
            disabled={pending}
          >
            Erase personal data
          </Button>
        </div>
      </div>
      <p
        role="status"
        aria-live="polite"
        className={cn("mt-2 min-h-5 text-sm", message && !message.ok && "text-red-700")}
      >
        {message?.text}
      </p>

      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Erase {customerName}?</DialogTitle>
            <DialogDescription>
              This cannot be undone. The name, email ({customerEmail}), phone, address and the
              customer&apos;s own inquiry note are replaced with “[erased]” on all{" "}
              {orderCount === 1 ? "1 order" : `${orderCount} orders`} and removed from the customer
              record. Order numbers, items and totals are kept.
            </DialogDescription>
          </DialogHeader>
          <ul className="text-ink-700 list-disc space-y-1 pl-5 text-sm">
            <li>Staff notes on those orders are kept: check them for personal details first.</li>
            <li>Also delete their emails from the company inbox.</li>
            <li>Database backups keep data for up to 35 days.</li>
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={erase} disabled={pending}>
              {pending ? "Erasing…" : "Erase permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
