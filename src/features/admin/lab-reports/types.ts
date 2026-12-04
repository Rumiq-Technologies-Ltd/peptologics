import type { CoaLabId } from "@/features/coa/constants/labs";

/** The shapes the admin lab-report screens use. Plain data, safe to hand to the browser. */

export type CoaReportRole = "current" | "previous" | "archived";

export interface AdminCoaReport {
  id: string;
  productId: string;
  /** Null for a report issued to another company, which has no lab verification (D27). */
  labId: CoaLabId | null;
  reportCode: string | null;
  lot: string | null;
  purity: string | null;
  /** `/coa/<file>` or a media address. Null on a link-only report. */
  file: string | null;
  role: CoaReportRole;
  previousLabel: string | null;
  version: number;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A product as the lab-report screens need it. */
export interface CoaProductRef {
  id: string;
  name: string;
  slug: string;
  status: string;
  strength: number;
  strengthUnit: string;
}

export interface CoaProductSummary {
  product: CoaProductRef;
  currentCount: number;
  labs: CoaLabId[];
  hasOtherCompanyReport: boolean;
  /** True when no live (current or previous) report exists: "no COA". */
  hasNoCoa: boolean;
}

export interface CoaProductDetail {
  product: CoaProductRef;
  current: AdminCoaReport[];
  previous: AdminCoaReport | null;
  archived: AdminCoaReport[];
  /** Whether the "Previous certificate" would show on /lab-testing today (the existing rule). */
  previousShows: boolean;
  /** The archived reports that could be set as the "Previous certificate" under today's rule. */
  eligiblePreviousIds: string[];
  /** PL3, PL2 and Elora reports are link-only (D22, D25). */
  linkOnly: boolean;
}

export interface CoaActor {
  email: string;
  role: "owner" | "editor";
  requestId: string;
}

export interface CoaChangeOutcome {
  report: AdminCoaReport;
  changedFields: string[];
}

/** One report found by the admin search, with the product it belongs to. */
export interface CoaReportMatch {
  report: AdminCoaReport;
  product: CoaProductRef;
  /** The lab's short name, or null for another company's report. */
  labName: string | null;
}
