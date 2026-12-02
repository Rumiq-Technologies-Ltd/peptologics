import type { CoaLabId } from "@/features/coa/constants/labs";

/**
 * The shapes and display rules for Certificates of Analysis. The reports themselves live in
 * DynamoDB, edited at `/admin/lab-reports` (D42); no report data is kept in code.
 *
 * An entry is keyed by the **product slug** and has one of two shapes:
 *
 * - **Hosted**: one current report with a `file` in `public/coa/` (an image scan or a PDF).
 *   It may also carry a `previous` report with its own file.
 * - **Link-only**: one or more current reports with no `file`. No scan, image or PDF of the
 *   report is shown or stored here; the customer is sent to the lab's own record.
 *
 * Every ID is read from the laboratory's own report. A product with no entry shows no COA.
 */
export interface CoaVerification {
  labId: CoaLabId;
  /** Exactly as the laboratory prints it. */
  reportId: string;
}

export interface CoaReport {
  /** Which lab issued it and the code to look it up by. Null for a report we cannot verify. */
  verification: CoaVerification | null;
  /** The lot, as the lab prints it. */
  lot?: string;
  /** Measured purity as the lab states it, for example "99.88%". */
  purity?: string;
  /** Path under `public/`. Absent on a link-only report. */
  file?: string;
}

export interface PreviousCoaReport extends CoaReport {
  /** Button text. Defaults to "Previous certificate". */
  label?: string;
}

export interface CoaEntry {
  current: readonly CoaReport[];
  previous?: PreviousCoaReport;
}

export const DEFAULT_PREVIOUS_LABEL = "Previous certificate";

export function isPdf(file: string): boolean {
  return file.toLowerCase().endsWith(".pdf");
}

/** A link-only entry has no hosted file on any current report. */
export function isLinkOnly(entry: CoaEntry): boolean {
  return entry.current.every((report) => !report.file);
}

/**
 * The "Previous certificate" report, or null.
 *
 * Shown only when every file is hosted on this site (so link-only products never get it,
 * even with reports from two labs) and the product has COAs from both testing labs.
 */
export function getPreviousReport(entry: CoaEntry): PreviousCoaReport | null {
  const { previous } = entry;
  if (!previous?.file || entry.current.some((report) => !report.file)) return null;

  const labs = new Set<CoaLabId | undefined>(
    [...entry.current, previous].map((report) => report.verification?.labId),
  );

  return labs.has("axiom") && labs.has("bioviridian") ? previous : null;
}
