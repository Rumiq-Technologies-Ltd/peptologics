"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/features/admin/components/ConfirmDialog";
import { exportCustomersAction } from "@/features/admin/customers/actions/customerActions";
import { notify } from "@/features/admin/utils/notify";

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

  function confirm(): void {
    startTransition(async () => {
      const result = await exportCustomersAction(filter);
      if (result.success && result.csv) download(result.csv.text, result.csv.filename);
      if (result.success) notify.success(result.message);
      else notify.error(result.message);
      setOpen(false);
    });
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} disabled={count === 0}>
        Export CSV
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => !pending && setOpen(next)}
        title={`Export ${count} ${count === 1 ? "customer" : "customers"}?`}
        description="The file holds names, emails, phone numbers, cities, tags and totals: a copy of personal data. Keep it safe and delete it when you are done. It leaves out notes and street addresses. This export is recorded in Activity, with the number of customers only."
        confirmLabel={pending ? "Preparing…" : "Download CSV"}
        busy={pending}
        onConfirm={confirm}
      />
    </>
  );
}
