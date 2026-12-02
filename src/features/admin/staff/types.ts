import type { AdminRole } from "@/lib/admin/roles";
import type { StaffStatus } from "@/lib/admin/staffDirectory";

/** One row of the Staff screen: only these four facts (plus what the buttons need). */
export interface StaffMember {
  id: string;
  email: string;
  role: AdminRole | null;
  status: StaffStatus;
  /** ISO 8601, UTC. */
  createdAt: string | null;
  /** True for the signed-in Owner's own row: their role cannot be changed or turned off here. */
  isYou: boolean;
}

/** Who is acting, for the guards and the audit log. */
export interface StaffActor {
  sub: string;
  email: string;
  role: AdminRole;
  requestId: string;
}

export type StaffActionResult =
  | { success: true; message: string }
  | {
      success: false;
      message: string;
      code: "VALIDATION_FAILED" | "NOT_FOUND" | "ERROR";
      fieldErrors?: Record<string, string[]>;
    };
