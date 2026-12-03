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

/** What each role can do, as the people who hold it should read it. Checked against the permission code. */
export const ROLE_RIGHTS: Record<AdminRole, { summary: string; can: string[]; cannot?: string }> = {
  owner: {
    summary: "Everything",
    can: [
      "Everything an Editor can do",
      "Lab reports, discounts, customer export and erase",
      "Staff, activity and settings",
      "Legal pages and compliance notices",
    ],
  },
  editor: {
    summary: "Day-to-day work",
    can: [
      "Products and orders",
      "Customers (notes and tags)",
      "Website content, except legal pages and compliance notices",
    ],
    cannot: "Cannot see lab reports, discounts, staff, activity or settings.",
  },
};
