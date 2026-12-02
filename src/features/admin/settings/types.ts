import type {
  SettingsContentByGroup,
  SettingsGroupId,
} from "@/features/settings/constants/registry";
import type { AuditActor } from "@/features/admin/services/auditItem";

/** The shapes the admin Settings screen uses. Plain data, safe to hand to the browser. */

export type SettingsActor = AuditActor;

/** One group as its form needs it. */
export interface GroupEdit<G extends SettingsGroupId = SettingsGroupId> {
  id: G;
  content: SettingsContentByGroup[G];
  /** The version the form is opened at; a save must carry it. 0 means nothing saved yet. */
  version: number;
  isDefault: boolean;
  /** A stored item exists but no longer passes its schema (the site uses the default). */
  unreadable: boolean;
  updatedAt: string | null;
}

export interface SettingsOverview {
  store: GroupEdit<"store">;
  recipients: GroupEdit<"recipients">;
  pause: GroupEdit<"pause">;
  compliance: GroupEdit<"compliance">;
  /** The values shown to visitors when Settings has none: the Amplify ones. */
  fallback: { contactEmail: string | null; recipients: string[] };
  /** Whether this site can send email at all. Off on staging. */
  emailOn: boolean;
}

export interface SaveOutcome {
  group: GroupEdit;
  changed: boolean;
  /** What the save did to the pause, so the screen and Activity can say it. */
}

/** What the confirm pop-up needs before a compliance change is saved. */
export interface CompliancePreview {
  /** Plain-language lines such as "Minimum age 21 → 18". Empty when nothing changed. */
  changes: string[];
  /** Whether the change makes every visitor confirm again. */
  asksVisitorsAgain: boolean;
  /** Legal pages edited in Content that still contain the old age and must be updated by hand. */
  staleLegalPages: string[];
}

export type TestEmailOutcome =
  | { status: "sent"; message: string }
  | { status: "email_off" | "rate_limited" | "invalid" | "failed"; message: string };
