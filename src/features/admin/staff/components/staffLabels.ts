import type { AdminRole } from "@/lib/admin/roles";
import type { StaffStatus } from "@/lib/admin/staffDirectory";

export const ROLE_LABEL: Record<AdminRole, string> = { owner: "Owner", editor: "Editor" };

export function roleLabel(role: AdminRole | null): string {
  return role ? ROLE_LABEL[role] : "No role";
}

export const STATUS_LABEL: Record<StaffStatus, string> = {
  invited: "Invited",
  active: "Active",
  off: "Turned off",
};

/** Said on every confirm step that signs someone out: their current token can outlive the change. */
export const TAKES_EFFECT_NOTE =
  "They are signed out everywhere. The change takes effect within 30 minutes, when their current access expires.";
