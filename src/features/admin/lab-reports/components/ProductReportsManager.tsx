"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowLeftIcon, ExternalLinkIcon, PlusIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CoaActionResult } from "@/features/admin/lab-reports/actions/actionResult";
import {
  archiveReportAction,
  restoreReportAction,
  setPreviousReportAction,
} from "@/features/admin/lab-reports/actions/coaActions";
import type { AdminCoaReport, CoaProductDetail } from "@/features/admin/lab-reports/types";
import { isPdfReference } from "@/features/admin/lab-reports/utils/coaRules";
import { COA_LABS } from "@/features/coa/constants/labs";
import { cn } from "@/utils/cn";

import { ArchiveReportDialog, RestoreReportDialog, SetPreviousDialog } from "./CoaConfirmDialogs";
import { CoaReportDialog } from "./CoaReportDialog";

interface ProductReportsManagerProps {
  detail: CoaProductDetail;
  uploadEnabled: boolean;
}

/** A short name for a report in titles and buttons: the lab and code, or "Other company". */
function reportName(report: AdminCoaReport): string {
  return report.labId && report.reportCode
    ? `${COA_LABS[report.labId].shortName} ${report.reportCode}`
    : "the other company's report";
}

type Dialog =
  | { kind: "add" }
  | { kind: "edit"; report: AdminCoaReport }
  | { kind: "archive"; report: AdminCoaReport }
  | { kind: "restore"; report: AdminCoaReport }
  | { kind: "previous"; report: AdminCoaReport };

/**
 * One product's lab reports: current, the previous certificate, and the archive. Every change is a
 * server action; the page is then refreshed so it always shows what is saved. A stale version
 * answers "Reload" and refreshes too.
 */
export function ProductReportsManager({ detail, uploadEnabled }: ProductReportsManagerProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const { product, current, previous, archived, eligiblePreviousIds, previousShows, linkOnly } =
    detail;

  function finish(result: CoaActionResult): void {
    setStatus({ ok: result.success, text: result.message });
    setDialog(null);
    if (result.success || result.code === "VERSION_CONFLICT") router.refresh();
  }

  function run(task: () => Promise<CoaActionResult>): void {
    setStatus(null);
    startTransition(async () => finish(await task()));
  }

  const target = dialog && dialog.kind !== "add" ? dialog.report : null;

  return (
    <div>
      <Link
        href="/admin/lab-reports"
        className="text-ink-700 inline-flex items-center gap-1 text-sm underline-offset-4 hover:underline"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" /> All lab reports
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-ink-950 text-2xl font-bold">{product.name}</h1>
          <p className="text-ink-600 font-mono text-xs">
            {product.slug}
            {product.status === "archived" ? " · archived (not shown on Lab Testing)" : ""}
          </p>
        </div>
        <Button onClick={() => setDialog({ kind: "add" })}>
          <PlusIcon aria-hidden="true" /> Add report
        </Button>
      </div>

      {linkOnly ? (
        <p className="text-ink-700 mt-3 text-sm">
          PL3, PL2 and Elora reports are link-only: customers are sent to the lab&apos;s own record,
          so no file can be added.
        </p>
      ) : null}

      <p
        role="status"
        aria-live="polite"
        className={cn("mt-3 min-h-5 text-sm", status && !status.ok && "text-red-700")}
      >
        {status?.text}
      </p>

      <Section title="Current reports" count={current.length}>
        {current.length === 0 ? (
          <Empty
            title="No lab report yet"
            body="This product shows no COA on Lab Testing. Add one to publish it."
          />
        ) : (
          current.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              actions={
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => setDialog({ kind: "edit", report })}
                  >
                    Edit <span className="sr-only">{reportName(report)}</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() => setDialog({ kind: "archive", report })}
                  >
                    Archive <span className="sr-only">{reportName(report)}</span>
                  </Button>
                </>
              }
            />
          ))
        )}
      </Section>

      <Section title="Previous certificate" count={previous ? 1 : 0}>
        {previous ? (
          <>
            <ReportCard
              report={previous}
              note={previous.previousLabel ? `Button label: ${previous.previousLabel}` : undefined}
              actions={
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => setDialog({ kind: "edit", report: previous })}
                  >
                    Edit <span className="sr-only">{reportName(previous)}</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() => setDialog({ kind: "archive", report: previous })}
                  >
                    Archive <span className="sr-only">{reportName(previous)}</span>
                  </Button>
                </>
              }
            />
            <p className={cn("text-sm", previousShows ? "text-ink-700" : "text-amber-800")}>
              {previousShows
                ? "Shown on Lab Testing behind the current certificate."
                : "Not shown on Lab Testing: it needs every report to have a file hosted here, and reports from both labs."}
            </p>
          </>
        ) : (
          <Empty
            title="No previous certificate"
            body="Archive an older report, then set it as previous here. It only shows when every report has a file and both labs are involved."
          />
        )}
      </Section>

      <Section title="Archived" count={archived.length}>
        {archived.length === 0 ? (
          <Empty
            title="Nothing archived"
            body="Archived reports are hidden from Lab Testing and can be restored."
          />
        ) : (
          archived.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              actions={
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => setDialog({ kind: "restore", report })}
                  >
                    Restore <span className="sr-only">{reportName(report)}</span>
                  </Button>
                  {eligiblePreviousIds.includes(report.id) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => setDialog({ kind: "previous", report })}
                    >
                      Set as previous <span className="sr-only">{reportName(report)}</span>
                    </Button>
                  ) : null}
                </>
              }
            />
          ))
        )}
      </Section>

      {dialog && (dialog.kind === "add" || dialog.kind === "edit") ? (
        <CoaReportDialog
          // A fresh form for each report, so one report's values never leak into the next.
          key={dialog.kind === "edit" ? dialog.report.id : "add"}
          open
          onClose={() => setDialog(null)}
          onDone={finish}
          productId={product.id}
          productName={product.name}
          linkOnly={linkOnly}
          uploadEnabled={uploadEnabled}
          report={dialog.kind === "edit" ? dialog.report : undefined}
        />
      ) : null}

      <ArchiveReportDialog
        reportName={dialog?.kind === "archive" ? reportName(dialog.report) : null}
        lastCurrent={
          dialog?.kind === "archive" && dialog.report.role === "current" && current.length === 1
        }
        pending={pending}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (target) run(() => archiveReportAction(product.id, target.id, target.version));
        }}
      />
      <RestoreReportDialog
        reportName={dialog?.kind === "restore" ? reportName(dialog.report) : null}
        pending={pending}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (target) run(() => restoreReportAction(product.id, target.id, target.version));
        }}
      />
      <SetPreviousDialog
        // Remounts per report so the label starts empty each time.
        key={dialog?.kind === "previous" ? dialog.report.id : "closed"}
        reportName={dialog?.kind === "previous" ? reportName(dialog.report) : null}
        replacedName={previous ? reportName(previous) : null}
        pending={pending}
        onCancel={() => setDialog(null)}
        onConfirm={(label) => {
          if (target) {
            run(() => setPreviousReportAction(product.id, target.id, target.version, label ?? ""));
          }
        }}
      />
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6" aria-label={title}>
      <h2 className="text-ink-950 text-lg font-semibold">
        {title} <span className="text-ink-600 text-sm font-normal">({count})</span>
      </h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="border-ink-200 rounded-lg border border-dashed bg-white p-5">
      <p className="text-ink-950 text-sm font-medium">{title}</p>
      <p className="text-ink-700 mt-1 text-sm">{body}</p>
    </div>
  );
}

function ReportCard({
  report,
  actions,
  note,
}: {
  report: AdminCoaReport;
  actions: React.ReactNode;
  note?: string;
}) {
  return (
    <div className="border-ink-200 flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-white p-4">
      <div className="min-w-0 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-ink-950 font-semibold">
            {report.labId ? COA_LABS[report.labId].name : "Another company's report"}
          </span>
          {report.labId ? null : (
            <Badge className="bg-ink-200 text-ink-800">No lab verification</Badge>
          )}
          {!report.file ? <Badge className="bg-ink-200 text-ink-800">Link only</Badge> : null}
        </p>
        <dl className="text-ink-700 mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          {report.reportCode ? (
            <>
              <dt>Code</dt>
              <dd className="font-mono">{report.reportCode}</dd>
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
        </dl>
        {report.file ? (
          <a
            href={report.file}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary mt-2 inline-flex items-center gap-1 underline underline-offset-4"
          >
            <ExternalLinkIcon className="size-4" aria-hidden="true" />
            {isPdfReference(report.file) ? "Open PDF" : "Open image"}{" "}
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null}
        {note ? <p className="text-ink-600 mt-1">{note}</p> : null}
      </div>
      <div className="flex shrink-0 gap-2">{actions}</div>
    </div>
  );
}
