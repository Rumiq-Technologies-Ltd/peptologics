"use client";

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
import { exportCustomersAction } from "@/features/admin/customers/actions/customerActions";
import { cn } from "@/utils/cn";

interface ExportCustomersButtonProps {
  /** The list's address-bar filter, so the file matches the list on screen. */
  filter: Record<string, string | undefined>;
  count: number;
}

/** Hands the browser the CSV text as a file, without a second request. */
function download(text: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Export to CSV (Owner only; the server refuses anyone else). A confirm step names what leaves the
 * site: the file is a copy of personal data. The export is logged by count only.
 */
export function ExportCustomersButton({ filter, count }: ExportCustomersButtonProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function confirm(): void {
    startTransition(async () => {
      const result = await exportCustomersAction(filter);
      if (result.success && result.csv) download(result.csv.text, result.csv.filename);
      setMessage({ ok: result.success, text: result.message });
      setOpen(false);
    });
  }

  return (
    <div className="text-right">
      <Button variant="outline" onClick={() => setOpen(true)} disabled={count === 0}>
        Export CSV
      </Button>
      <p
        role="status"
        aria-live="polite"
        className={cn("mt-1 min-h-5 text-sm", message && !message.ok && "text-red-700")}
      >
        {message?.text}
      </p>

      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Export {count} {count === 1 ? "customer" : "customers"}?
            </DialogTitle>
            <DialogDescription>
              The file holds names, emails, phone numbers, cities, tags and totals: a copy of
              personal data. Keep it safe and delete it when you are done. It leaves out notes and
              street addresses. This export is recorded in Activity, with the number of customers
              only.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={confirm} disabled={pending}>
              {pending ? "Preparing…" : "Download CSV"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
