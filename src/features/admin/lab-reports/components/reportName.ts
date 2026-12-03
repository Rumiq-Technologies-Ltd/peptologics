import type { AdminCoaReport } from "@/features/admin/lab-reports/types";
import { COA_LABS } from "@/features/coa/constants/labs";

/** A short name for a report in titles, toasts and buttons: the lab and code, or "Other company". */
export function reportName(report: AdminCoaReport): string {
  return report.labId && report.reportCode
    ? `${COA_LABS[report.labId].shortName} ${report.reportCode}`
    : "the other company's report";
}
