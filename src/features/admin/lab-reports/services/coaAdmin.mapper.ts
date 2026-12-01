import type { AdminCoaReport, CoaReportRole } from "@/features/admin/lab-reports/types";
import type { CoaLabId } from "@/features/coa/constants/labs";
import type { Item } from "@/lib/dynamodb/entities";

const ROLES: readonly CoaReportRole[] = ["current", "previous", "archived"];

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** A stored report item to the admin's shape. Absent attributes are DynamoDB's nulls. */
export function toAdminCoaReport(item: Item): AdminCoaReport {
  const createdAt =
    typeof item.created_at === "string" ? item.created_at : new Date(0).toISOString();
  const role = ROLES.find((candidate) => candidate === item.role) ?? "archived";

  return {
    id: String(item.id),
    productId: String(item.product_id),
    labId: (text(item.lab_id) as CoaLabId | null) ?? null,
    reportCode: text(item.report_code),
    lot: text(item.lot),
    purity: text(item.purity),
    file: text(item.file),
    role,
    previousLabel: text(item.previous_label),
    version: typeof item.version === "number" ? item.version : 0,
    deletedAt: text(item.deleted_at),
    createdAt,
    updatedAt: typeof item.updated_at === "string" ? item.updated_at : createdAt,
  };
}

/** Oldest first, so a product's reports keep a stable order. */
export function byCreated(a: AdminCoaReport, b: AdminCoaReport): number {
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}
