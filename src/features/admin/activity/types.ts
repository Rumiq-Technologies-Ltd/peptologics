import type { AdminRole } from "@/lib/admin/roles";

/**
 * One field that moved, in words a person can read. Built from the stored `changes` through a
 * fixed allow-list (see `activityLabels`): a field that is not on the list never appears.
 * `from` and `to` are both null when only the fact of a change is shown (the field holds free
 * text or personal data), and `from` is null when there is no earlier value to show.
 */
export interface ActivityChange {
  label: string;
  from: string | null;
  to: string | null;
}

export interface ActivityEntry {
  id: string;
  /** ISO 8601, UTC. */
  timestamp: string;
  actorEmail: string;
  actorRole: AdminRole | null;
  /** The raw action name, for the filter and tests. */
  action: string;
  areaLabel: string;
  /** A readable action, for example "Changed the role of". */
  actionLabel: string;
  /** What it touched: a name or number where we know one. Null when there is none. */
  subject: string | null;
  /** A short detail, for example "Editor → Owner" or "version 5". Null when there is none. */
  detail: string | null;
  /** The fields that moved and are safe to show. Empty when there are none. */
  changes: ActivityChange[];
  /** The admin page for the item, when one exists. */
  href: string | null;
}

export interface ActivityFilters {
  /** `yyyy-mm`, UTC. */
  month: string;
  /** Part of an email address. */
  person?: string;
  /** An `ACTIVITY_AREAS` id. */
  area?: string;
}

export interface ActivityPage {
  entries: ActivityEntry[];
  /** Opaque cursor for the next page, or null at the end of the month. */
  nextCursor: string | null;
}
