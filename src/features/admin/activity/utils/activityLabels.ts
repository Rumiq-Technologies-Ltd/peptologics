import { STATUS_DISPLAY } from "@/features/admin/constants/statusTone";
import { SECTIONS, type SectionId } from "@/features/content/constants/registry";
import { SETTINGS_DEFINITIONS, isSettingsGroup } from "@/features/settings/constants/registry";
import { formatCurrencyExact } from "@/utils/formatCurrency";

import type { ActivityChange } from "../types";

/**
 * The words of the activity log: what each action is called, how a change reads, and what is
 * never shown. Pure, so the rules are testable without AWS.
 *
 * The stored `changes` can hold anything an admin screen once wrote, so nothing is shown unless a
 * rule below names the field for that action (layer one). Whatever a rule produces is then
 * checked again (layer two): only a short plain value passes, and anything that looks like an
 * email address is dropped. A value that fails the check is shown as "changed", with no value.
 */

type Changes = Record<string, { from?: unknown; to?: unknown }>;
type Formatter = (value: unknown, changes: Changes) => string | null;

interface FieldRule {
  label: string;
  /** Absent: only the fact that the field changed is shown, never its value. */
  format?: Formatter;
}

const MAX_VALUE_LENGTH = 60;

/** Layer two: a short, single-line value with no email address in it. */
export function isSafeText(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= MAX_VALUE_LENGTH &&
    !value.includes("@") &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

const only = (label: string): FieldRule => ({ label });
const field = (label: string, format: Formatter): FieldRule => ({ label, format });

const asText: Formatter = (value) =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : null;
const asNumber: Formatter = (value) =>
  typeof value === "number" && Number.isFinite(value) ? String(value) : null;
const asMoney: Formatter = (value) =>
  typeof value === "number" && Number.isFinite(value) ? formatCurrencyExact(value) : null;
const asOnOff: Formatter = (value) => (typeof value === "boolean" ? (value ? "On" : "Off") : null);
const asWord: Formatter = (value) =>
  typeof value === "string" && value ? value.charAt(0).toUpperCase() + value.slice(1) : null;
const asDays: Formatter = (value) =>
  typeof value === "number" && Number.isFinite(value) ? `${value} days` : null;
const asDay: Formatter = (value) => {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);
};

function fromMap(map: Record<string, { label: string }>): Formatter {
  return (value) => (typeof value === "string" ? (map[value]?.label ?? null) : null);
}

/** A discount's value is dollars (cents) or a percent; the change only says which if it says so. */
const discountValue: Formatter = (value, changes) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const kind = changes.valueType?.to;
  if (kind === "percent") return `${value}%`;
  if (kind === "fixed") return formatCurrencyExact(value);
  return null;
};

const ORDER_RULES: Record<string, FieldRule> = {
  status: field("status", fromMap(STATUS_DISPLAY.order)),
};

const PRODUCT_RULES: Record<string, FieldRule> = {
  name: field("name", asText),
  slug: field("web address", asText),
  category: field("category", asWord),
  strength: field("strength", asNumber),
  strengthUnit: field("unit", asText),
  priceCents: field("price", asMoney),
  status: field("status", fromMap(STATUS_DISPLAY.product)),
  featured: field("featured", asOnOff),
  description: only("description"),
  imageUrl: only("photo"),
  // `sortOrder` is deliberately absent: a display number is not worth a line.
};

const COA_RULES: Record<string, FieldRule> = {
  lot: field("lot", asText),
  purity: field("purity", asText),
  role: field("kind", asWord),
  file: only("certificate file"),
  previousLabel: only("previous-certificate label"),
};

const DISCOUNT_RULES: Record<string, FieldRule> = {
  label: only("name"),
  method: field("method", asWord),
  kind: field("applies to", (value) =>
    value === "order" ? "whole order" : value === "products" ? "chosen products" : null,
  ),
  valueType: field("type of value", (value) =>
    value === "percent" ? "percentage" : value === "fixed" ? "fixed amount" : null,
  ),
  value: field("value", discountValue),
  code: field("code", asText),
  minSpendCents: field("minimum spend", asMoney),
  minItems: field("minimum items", asNumber),
  maxUses: field("maximum uses", asNumber),
  oncePerCustomer: field("one use per customer", asOnOff),
  startsAt: field("start", asDay),
  endsAt: field("end", asDay),
  announcement: only("announcement"),
  targets: only("products it applies to"),
};

const SETTINGS_RULES: Record<string, FieldRule> = {
  minimum_age: field("minimum age", asNumber),
  reminder_days: field("research-use reminder", asDays),
  enabled: field("pause", asOnOff),
  ends_at: field("pause ends", asDay),
  message: only("pause message"),
  contact_email: only("contact email"),
  phone: only("phone number"),
  address: only("business address"),
  reply_time_note: only("reply-time line"),
  addresses: only("email recipients"),
  // `version` and `ack_version` are bookkeeping, never shown.
};

const STAFF_RULES: Record<string, FieldRule> = {
  role: field("role", (value) =>
    value === "owner" ? "Owner" : value === "editor" ? "Editor" : "no role",
  ),
};

const CUSTOMER_RULES: Record<string, FieldRule> = {
  // Only the fact, and for tags the count. Never a note, a tag name or a contact detail.
  notes: only("note"),
  tags: field("number of tags", asNumber),
};

/** The rule set for an action. An action not listed shows no changes at all. */
function rulesFor(action: string): Record<string, FieldRule> | null {
  if (action === "order_status_changed") return ORDER_RULES;
  if (/^product_(created|updated)$/.test(action)) return PRODUCT_RULES;
  // Archive and restore say what happened in the verb: no "kind from … to …" part.
  if (/^coa_report_(added|updated)$/.test(action)) return COA_RULES;
  if (/^discount_(created|updated)$/.test(action)) return DISCOUNT_RULES;
  if (action.startsWith("settings_")) return SETTINGS_RULES;
  if (action === "staff_role_changed") return STAFF_RULES;
  if (action === "customer_notes_updated" || action === "customer_tags_updated") {
    return CUSTOMER_RULES;
  }
  return null;
}

function safeOrNull(value: string | null): string | null {
  return value !== null && isSafeText(value) ? value : null;
}

/**
 * The changes of one audit entry that may be shown, in the order the rule lists them. A field
 * with no rule is skipped; a field whose value is not safe is shown as "changed" without it.
 */
export function describeChanges(action: string, stored: unknown): ActivityChange[] {
  const rules = rulesFor(action);
  if (!rules || typeof stored !== "object" || stored === null || Array.isArray(stored)) return [];
  const changes = stored as Changes;

  const shown: ActivityChange[] = [];
  for (const [key, rule] of Object.entries(rules)) {
    const change = changes[key];
    if (!change || typeof change !== "object") continue;

    if (!rule.format) {
      shown.push({ label: rule.label, from: null, to: null });
      continue;
    }

    const to = safeOrNull(rule.format(change.to, changes));
    const from = safeOrNull(rule.format(change.from, changes));
    // No usable new value: say only that the field changed, never guess.
    shown.push(
      to === null ? { label: rule.label, from: null, to: null } : { label: rule.label, from, to },
    );
  }
  return shown;
}

/** "price from $149 to $159", "price set to $159", or just "photo". */
export function sentenceOfChange(change: ActivityChange): string {
  if (change.to === null) return change.label;
  if (change.from === null || change.from === change.to)
    return `${change.label} set to ${change.to}`;
  return `${change.label} from ${change.from} to ${change.to}`;
}

const ACTION_LABELS: Record<string, string> = {
  sign_in: "Signed in",
  sign_out: "Signed out",
  access_denied: "Was refused access",
  product_created: "Added product",
  product_updated: "Changed product",
  product_archived: "Archived product",
  product_restored: "Restored product",
  product_reordered: "Reordered the product list",
  product_image_uploaded: "Uploaded a product photo",
  order_status_changed: "Changed order",
  order_viewed: "Viewed order",
  order_hidden: "Hid order",
  order_restored: "Restored order",
  order_note_added: "Added a note to order",
  coa_report_added: "Added lab report",
  coa_report_updated: "Updated lab report",
  coa_report_archived: "Archived lab report",
  coa_report_restored: "Restored lab report",
  coa_previous_set: "Set the previous certificate:",
  coa_file_uploaded: "Uploaded a certificate file",
  content_saved: "Edited",
  content_restored: "Restored the previous version of",
  content_image_uploaded: "Uploaded a content picture",
  staff_invited: "Invited",
  staff_invite_sent_again: "Sent the invitation again to",
  staff_role_changed: "Changed the role of",
  staff_disabled: "Turned off",
  staff_enabled: "Turned back on",
  discount_created: "Created discount",
  discount_updated: "Changed discount",
  discount_turned_off: "Turned off discount",
  discount_turned_on: "Turned back on discount",
  customer_viewed: "Viewed a customer",
  customer_notes_updated: "Changed the note of a customer",
  customer_tags_updated: "Changed the tags of a customer",
  customer_totals_recalculated: "Recalculated the totals of a customer",
  customer_erased: "Erased a customer",
  customers_exported: "Exported customers",
  settings_saved: "Changed the settings",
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

/** Short page names for "Home › Top of the page". A legal page is its own section. */
const CONTENT_PAGE_NAMES: Record<string, string> = {
  home: "Home",
  about: "About",
  contact: "Contact",
  "lab-testing": "Lab testing",
  site: "Site-wide",
};

/** "Home › Top of the page", or the section's own name; null when the section is unknown. */
export function contentSubject(target: string | null): string | null {
  if (!target) return null;
  const definition = SECTIONS[target as SectionId] as (typeof SECTIONS)[SectionId] | undefined;
  if (!definition) return null;
  const page = CONTENT_PAGE_NAMES[definition.page];
  return page ? `${page} › ${definition.label}` : definition.label;
}

/** A settings group's name ("Compliance"), or null for an unknown group. */
export function settingsSubject(target: string | null): string | null {
  return target && isSettingsGroup(target) ? SETTINGS_DEFINITIONS[target].label : null;
}

/** The email of a staff target (`<email> (<cognito id>)`), never the id. Null if it is not one. */
export function staffSubject(target: string | null): string | null {
  const email = target?.split(" (")[0]?.trim() ?? "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** What a lab report with no lab and no code is called in a line ("Archived lab report … on PL3 30 mg" reads badly with a repeated "lab report"). */
export const OTHER_COMPANY_REPORT = "another company's report";

/**
 * How an activity line names a lab report that was found: the lab's short name and its code, or,
 * with either missing (another company's report), a plain phrase. Only a lab's own short name and
 * a code reach the line, never an id or any personal data.
 */
export function reportSubjectName(labShortName: string | undefined, code: string | null): string {
  return labShortName && code ? `${labShortName} ${code}` : OTHER_COMPANY_REPORT;
}

/**
 * The verb for a lab-report line. A report that is another company's is named in full in the
 * subject, so the verb drops "lab report": "Archived another company's report on PL3 30 mg", not
 * "Archived lab report another company's report on …". Every other line keeps its label.
 */
export function reportActionLabel(action: string, subject: string | null): string {
  const label = actionLabel(action);
  return subject?.startsWith(OTHER_COMPANY_REPORT) ? label.replace(/ lab report$/, "") : label;
}
