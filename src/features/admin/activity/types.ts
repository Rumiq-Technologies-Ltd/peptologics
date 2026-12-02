import type { AdminRole } from "@/lib/admin/roles";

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
  /** A short detail, for example "Editor → Owner". Null when there is none. */
  detail: string | null;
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
