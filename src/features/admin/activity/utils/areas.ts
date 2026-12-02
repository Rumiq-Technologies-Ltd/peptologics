/**
 * The areas of the activity log, derived from the action name (product_*, order_*, coa_* ...).
 * Pure, so the filter and the labels are testable without AWS.
 */
export interface ActivityArea {
  id: string;
  label: string;
  /** An action belongs to the area when it starts with one of these. */
  prefixes: readonly string[];
}

export const ACTIVITY_AREAS: readonly ActivityArea[] = [
  { id: "product", label: "Products", prefixes: ["product_"] },
  { id: "order", label: "Orders", prefixes: ["order_"] },
  { id: "lab-report", label: "Lab reports", prefixes: ["coa_"] },
  { id: "content", label: "Content", prefixes: ["content_"] },
  { id: "staff", label: "Staff", prefixes: ["staff_"] },
  { id: "discount", label: "Discounts", prefixes: ["discount_"] },
  { id: "customer", label: "Customers", prefixes: ["customer_", "customers_"] },
  { id: "settings", label: "Settings", prefixes: ["settings_"] },
  { id: "sign-in", label: "Sign-in", prefixes: ["sign_in", "sign_out", "access_denied"] },
];

export function findArea(id: string | undefined): ActivityArea | null {
  return ACTIVITY_AREAS.find((area) => area.id === id) ?? null;
}

export function areaOfAction(action: string): ActivityArea | null {
  return ACTIVITY_AREAS.find((area) => area.prefixes.some((p) => action.startsWith(p))) ?? null;
}

const ACTION_LABELS: Record<string, string> = {
  sign_in: "Signed in",
  sign_out: "Signed out",
  access_denied: "Was refused access",
  staff_invited: "Invited",
  staff_invite_sent_again: "Sent the invitation again to",
  staff_role_changed: "Changed the role of",
  staff_disabled: "Turned off",
  staff_enabled: "Turned back on",
  discount_created: "Created",
  discount_updated: "Changed",
  discount_turned_off: "Turned off",
  discount_turned_on: "Turned back on",
  customer_viewed: "Viewed a customer",
  customer_notes_updated: "Changed the note of a customer",
  customer_tags_updated: "Changed the tags of a customer",
  customer_totals_recalculated: "Recalculated the totals of a customer",
  customer_erased: "Erased a customer",
  customers_exported: "Exported customers",
  settings_saved: "Changed the settings:",
  settings_paused: "Paused inquiries",
  settings_resumed: "Resumed inquiries",
  settings_test_email_sent: "Sent a test email to the new recipient list",
};

/** A readable action: the known ones by name, any other one as its own words. */
export function actionLabel(action: string): string {
  const known = ACTION_LABELS[action];
  if (known) return known;
  const words = action.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
