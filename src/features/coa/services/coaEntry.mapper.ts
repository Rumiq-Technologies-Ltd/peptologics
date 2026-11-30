import type { CoaLabId } from "@/features/coa/constants/labs";
import type { CoaEntry, CoaReport, PreviousCoaReport } from "@/features/coa/constants/coaReports";

/**
 * Turns one product's stored lab reports into the `CoaEntry` the library renders. Pure, and
 * shared by the public read and the admin (which asks "would the Previous certificate show?"),
 * so the two can never disagree.
 */
export interface StoredCoaReport {
  id: string;
  labId: CoaLabId | null;
  reportCode: string | null;
  lot: string | null;
  purity: string | null;
  file: string | null;
  role: "current" | "previous" | "archived";
  previousLabel: string | null;
  createdAt: string;
}

function toCoaReport(report: StoredCoaReport): CoaReport {
  return {
    verification:
      report.labId && report.reportCode
        ? { labId: report.labId, reportId: report.reportCode }
        : null,
    ...(report.lot ? { lot: report.lot } : {}),
    ...(report.purity ? { purity: report.purity } : {}),
    ...(report.file ? { file: report.file } : {}),
  };
}

function byCreated(a: StoredCoaReport, b: StoredCoaReport): number {
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

/** The entry for a product, or null when it has no current report (so no COA shows). */
export function buildCoaEntry(reports: readonly StoredCoaReport[]): CoaEntry | null {
  const current = reports.filter((report) => report.role === "current").sort(byCreated);
  if (current.length === 0) return null;

  const previous = reports.find((report) => report.role === "previous");
  const previousReport: PreviousCoaReport | undefined = previous
    ? {
        ...toCoaReport(previous),
        ...(previous.previousLabel ? { label: previous.previousLabel } : {}),
      }
    : undefined;

  return {
    current: current.map(toCoaReport),
    ...(previousReport ? { previous: previousReport } : {}),
  };
}
