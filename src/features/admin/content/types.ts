import type { SectionId } from "@/features/content/constants/registry";
import type { AuditActor } from "@/features/admin/services/auditItem";

/** The shapes the admin content screens use. Plain data, safe to hand to the browser. */

export type ContentActor = AuditActor;

export interface PreviousVersion {
  version: number;
  /** ISO 8601, UTC. Null for the text that ships in the code (version 0). */
  savedAt: string | null;
}

/** One section as the form needs it. */
export interface SectionEdit {
  id: SectionId;
  label: string;
  description: string;
  /** The current text: the saved one, or the text that ships in the code. */
  content: unknown;
  /** The version the form is opened at; a save must carry it. 0 means never edited. */
  version: number;
  /** True while the section shows the text that ships in the code. */
  isDefault: boolean;
  /** True when a stored item exists but no longer passes its schema (the page shows the default). */
  unreadable: boolean;
  previous: PreviousVersion | null;
  updatedAt: string | null;
}

export interface SectionSummary {
  id: SectionId;
  label: string;
  description: string;
  isDefault: boolean;
  version: number;
  updatedAt: string | null;
  unreadable: boolean;
}

export interface PageSummary {
  id: string;
  label: string;
  sections: SectionSummary[];
}

export interface SectionSaveOutcome {
  edit: SectionEdit;
  /** False when the text was identical to what is live, so nothing was written. */
  changed: boolean;
}
