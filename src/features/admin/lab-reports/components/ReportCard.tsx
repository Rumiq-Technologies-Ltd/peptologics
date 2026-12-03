"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ExternalLinkIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/features/admin/components/ConfirmDialog";
import {
  RowActionsButton,
  RowActionsMenu,
  RowActionsSeparator,
} from "@/features/admin/components/RowActionsMenu";
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import { useReversibleAction } from "@/features/admin/hooks/useReversibleAction";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import type { CoaActionResult } from "@/features/admin/lab-reports/actions/actionResult";
import {
  archiveReportAction,
  restoreReportAction,
} from "@/features/admin/lab-reports/actions/coaActions";
import type { AdminCoaReport } from "@/features/admin/lab-reports/types";
import { isPdfReference } from "@/features/admin/lab-reports/utils/coaRules";
import { COA_LABS } from "@/features/coa/constants/labs";
import { cn } from "@/utils/cn";

import { reportName } from "./reportName";

interface ReportCardProps {
  productId: string;
  report: AdminCoaReport;
  /** True when archiving this one leaves the product with no current report. */
  lastCurrent?: boolean;
  /** Archived reports that could become the Previous certificate get the menu item. */
  canSetPrevious?: boolean;
  note?: string;
  onEdit?: () => void;
  onSetPrevious?: () => void;
}

/**
 * One lab report. Archive and Restore save at once and toast with Undo after the server confirms
 * (Undo is the opposite action); the one exception is a product's last current report, which asks
 * first because the public Lab Testing page loses its COA. The report's lock version moves after
 * every save, so it lives in a ref that each answer updates.
 */
export function ReportCard({
  productId,
  report,
  lastCurrent = false,
  canSetPrevious = false,
  note,
  onEdit,
  onSetPrevious,
}: ReportCardProps) {
  const router = useRouter();
  const name = reportName(report);
  const archivedNow = report.role === "archived";
  const versionRef = useRef(report.version);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    versionRef.current = report.version;
  }, [report.version]);

  function settle(result: CoaActionResult): { success: boolean; message?: string } {
    if (result.success) {
      if (result.report) versionRef.current = result.report.version;
      router.refresh();
      return { success: true };
    }
    if (result.code === "VERSION_CONFLICT") router.refresh();
    return { success: false, message: result.message };
  }

  const archive = useReversibleAction<boolean>({
    run: async (archived) =>
      settle(
        archived
          ? await archiveReportAction(productId, report.id, versionRef.current)
          : await restoreReportAction(productId, report.id, versionRef.current),
      ),
    // The card moves sections only when the refreshed page arrives, so there is nothing to show early.
    apply: () => undefined,
    successMessage: (archived) => (archived ? `Archived ${name}.` : `Restored ${name}.`),
  });

  function requestArchive(): void {
    if (lastCurrent) setConfirming(true);
    else void archive.execute(true, false);
  }

  const certificate = report.file ? (
    <a
      href={report.file}
      target="_blank"
      rel="noopener noreferrer"
      className="text-brand-600 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4"
    >
      <ExternalLinkIcon className="size-4" aria-hidden="true" />
      View certificate
      <span className="sr-only">
        ({isPdfReference(report.file) ? "PDF" : "image"}, opens in a new tab)
      </span>
    </a>
  ) : null;

  return (
    <div
      className={cn(
        "border-ink-200 flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-white p-4",
        archivedNow && "bg-ink-50/70",
      )}
      aria-busy={archive.pending}
    >
      <div className="min-w-0 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-ink-950 font-semibold">
            {report.labId ? COA_LABS[report.labId].name : "Another company's report"}
          </span>
          {report.labId ? null : (
            <span className="bg-neutral-pill text-neutral-pill-foreground rounded-full px-2 py-1 text-xs leading-none font-medium">
              No lab verification
            </span>
          )}
          {!report.file ? (
            <span className="bg-neutral-pill text-neutral-pill-foreground rounded-full px-2 py-1 text-xs leading-none font-medium">
              Link only
            </span>
          ) : null}
          {archivedNow ? <StatusBadge domain="product" status="archived" /> : null}
        </p>
        <dl className="text-ink-700 mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          {report.reportCode ? (
            <>
              <dt>Code</dt>
              <dd className="admin-data">{report.reportCode}</dd>
            </>
          ) : null}
          {report.lot ? (
            <>
              <dt>Lot</dt>
              <dd>{report.lot}</dd>
            </>
          ) : null}
          {report.purity ? (
            <>
              <dt>Purity</dt>
              <dd>{report.purity}</dd>
            </>
          ) : null}
          <dt>Added</dt>
          <dd>
            <LocalTime value={report.createdAt} />
          </dd>
        </dl>
        {note ? <p className="text-ink-600 mt-1">{note}</p> : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {certificate}
        {onEdit && !archivedNow ? (
          <Button variant="outline" size="sm" disabled={archive.pending} onClick={onEdit}>
            Edit <span className="sr-only">{name}</span>
          </Button>
        ) : null}
        <RowActionsMenu label={`Actions for ${name}`}>
          {archivedNow ? (
            <RowActionsButton onSelect={() => void archive.execute(false, true)}>
              Restore
            </RowActionsButton>
          ) : null}
          {archivedNow && canSetPrevious && onSetPrevious ? (
            <RowActionsButton onSelect={onSetPrevious}>Set as previous</RowActionsButton>
          ) : null}
          {archivedNow ? null : (
            <>
              <RowActionsSeparator />
              <RowActionsButton onSelect={requestArchive}>Archive</RowActionsButton>
            </>
          )}
        </RowActionsMenu>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Archive ${name}?`}
        description="It will disappear from Lab Testing within about a minute. It is this product's only current report, so the product will have no COA. Nothing is deleted: you can restore it from the Archived list at any time."
        confirmLabel="Archive report"
        cancelLabel="Keep it"
        busy={archive.pending}
        onConfirm={() => {
          setConfirming(false);
          void archive.execute(true, false);
        }}
      />
    </div>
  );
}
