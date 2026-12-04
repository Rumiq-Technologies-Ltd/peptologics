"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ExternalLinkIcon, PlusIcon } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { notify } from "@/features/admin/utils/notify";
import type { CoaActionResult } from "@/features/admin/lab-reports/actions/actionResult";
import { setPreviousReportAction } from "@/features/admin/lab-reports/actions/coaActions";
import type { AdminCoaReport, CoaProductDetail } from "@/features/admin/lab-reports/types";
import { formatStrength } from "@/utils/formatStrength";
import { cn } from "@/utils/cn";

import { SetPreviousDialog } from "./CoaConfirmDialogs";
import { CoaReportDialog } from "./CoaReportDialog";
import { ReportCard } from "./ReportCard";
import { reportName } from "./reportName";

interface ProductReportsManagerProps {
  detail: CoaProductDetail;
  uploadEnabled: boolean;
}

type Dialog =
  | { kind: "add" }
  | { kind: "edit"; report: AdminCoaReport }
  | { kind: "previous"; report: AdminCoaReport };

/**
 * One product's lab reports: current, the previous certificate, and the archive (collapsed).
 * Archive and Restore live on each card; add, edit and "set as previous" open from here. Every
 * change is a server action and the page is then refreshed so it always shows what is saved.
 */
export function ProductReportsManager({ detail, uploadEnabled }: ProductReportsManagerProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const { product, current, previous, archived, eligiblePreviousIds, previousShows, linkOnly } =
    detail;

  /** The add/edit dialog's result: toast, close, and refresh so the page shows what is saved. */
  function finish(result: CoaActionResult): void {
    if (result.success) notify.success(result.message);
    else notify.error(result.message);
    setDialog(null);
    if (result.success || result.code === "VERSION_CONFLICT") router.refresh();
  }

  function setPrevious(report: AdminCoaReport, label: string | undefined): void {
    startTransition(async () =>
      finish(await setPreviousReportAction(product.id, report.id, report.version, label ?? "")),
    );
  }

  const add = (
    <Button variant="link" className="h-auto p-0" onClick={() => setDialog({ kind: "add" })}>
      Add report
    </Button>
  );

  return (
    <div>
      <PageHeader
        title={product.name}
        back={{ label: "All lab reports", href: "/admin/lab-reports" }}
        description={
          <span className="admin-data">
            {formatStrength(product.strength, product.strengthUnit as "mg" | "ml")} · {product.slug}
            {product.status === "archived" ? " · archived (not shown on Lab Testing)" : ""}
          </span>
        }
        actions={
          <>
            <Link
              href="/lab-testing"
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline" })}
            >
              <ExternalLinkIcon aria-hidden="true" /> View on site
              <span className="sr-only">(opens in a new tab)</span>
            </Link>
            <Button onClick={() => setDialog({ kind: "add" })}>
              <PlusIcon aria-hidden="true" /> Add report
            </Button>
          </>
        }
      />

      {linkOnly ? (
        <p className="text-ink-700 mb-4 text-sm">
          PL3, PL2 and Elora reports are link-only: customers are sent to the lab&apos;s own record,
          so no file can be added.
        </p>
      ) : null}

      <Section title="Current reports" count={current.length}>
        {current.length === 0 ? (
          <OneLine>
            No lab report yet. This product shows no COA on Lab Testing. {add} to publish it.
          </OneLine>
        ) : (
          <AnimatePresence initial={false}>
            {current.map((report) => (
              <CardMotion key={report.id}>
                <ReportCard
                  productId={product.id}
                  report={report}
                  lastCurrent={current.length === 1}
                  onEdit={() => setDialog({ kind: "edit", report })}
                />
              </CardMotion>
            ))}
          </AnimatePresence>
        )}
      </Section>

      <Section title="Previous certificate" count={previous ? 1 : 0}>
        {previous ? (
          <>
            <ReportCard
              productId={product.id}
              report={previous}
              note={previous.previousLabel ? `Button label: ${previous.previousLabel}` : undefined}
              onEdit={() => setDialog({ kind: "edit", report: previous })}
            />
            <p className={cn("text-sm", previousShows ? "text-ink-700" : "text-amber-800")}>
              {previousShows
                ? "Shown on Lab Testing behind the current certificate."
                : "Not shown on Lab Testing: it needs every report to have a file hosted here, and reports from both labs."}
            </p>
          </>
        ) : (
          <OneLine>
            No previous certificate. Archive an older report, then set it as previous. It only shows
            when every report has a file and both labs are involved.
          </OneLine>
        )}
      </Section>

      <section className="mt-8" aria-label="Archived">
        {archived.length === 0 ? (
          <OneLine>
            <span className="admin-section-title mr-2">Archived (0)</span> Nothing archived.
            Archived reports are hidden from Lab Testing and can be restored.
          </OneLine>
        ) : (
          <details className="group">
            <summary className="admin-section-title focus-visible:ring-ring cursor-pointer rounded-md py-1 outline-none focus-visible:ring-[3px]">
              Archived ({archived.length})
            </summary>
            <div className="mt-3 space-y-3">
              <AnimatePresence initial={false}>
                {archived.map((report) => (
                  <CardMotion key={report.id}>
                    <ReportCard
                      productId={product.id}
                      report={report}
                      canSetPrevious={eligiblePreviousIds.includes(report.id)}
                      onSetPrevious={() => setDialog({ kind: "previous", report })}
                    />
                  </CardMotion>
                ))}
              </AnimatePresence>
            </div>
          </details>
        )}
      </section>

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

      <SetPreviousDialog
        // Remounts per report so the label starts empty each time.
        key={dialog?.kind === "previous" ? dialog.report.id : "closed"}
        reportName={dialog?.kind === "previous" ? reportName(dialog.report) : null}
        replacedName={previous ? reportName(previous) : null}
        pending={pending}
        onCancel={() => setDialog(null)}
        onConfirm={(label) => {
          if (dialog?.kind === "previous") setPrevious(dialog.report, label);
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
    <section className="mt-8 first-of-type:mt-0" aria-label={title}>
      <h2 className="admin-section-title">
        {title} <span className="text-ink-600 text-sm font-normal">({count})</span>
      </h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

/** A report card that fades out when it leaves a list, and in when it arrives or returns. */
function CardMotion({ children }: { children: React.ReactNode }) {
  return (
    <m.div
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {children}
    </m.div>
  );
}

function OneLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-ink-200 text-ink-700 rounded-lg border border-dashed bg-white px-4 py-3 text-sm">
      {children}
    </p>
  );
}
