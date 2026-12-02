import "server-only";

import { recordAudit } from "@/features/admin/services/audit.service";
import { getStaffDirectory } from "@/lib/admin/cognitoStaff.server";

import { createStaffService, type StaffService } from "./staff.service";

let service: StaffService | undefined;

/** The staff service, or null when no user pool is configured (the admin is then off anyway). */
export function getStaffService(): StaffService | null {
  const directory = getStaffDirectory();
  if (!directory) return null;
  service ??= createStaffService({ directory, audit: recordAudit });
  return service;
}
