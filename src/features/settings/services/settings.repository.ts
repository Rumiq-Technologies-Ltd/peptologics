import type { AdminWriteStep } from "@/features/admin/services/adminCommit.types";
import type { Item } from "@/lib/dynamodb/entities";

export type SettingsConflictKind = "version";

export class SettingsWriteConflict extends Error {
  constructor(readonly kind: SettingsConflictKind = "version") {
    super(`Settings write refused: ${kind}`);
    this.name = "SettingsWriteConflict";
  }
}

export type SettingsWriteStep = AdminWriteStep<SettingsConflictKind>;

/** What the settings services need from storage, with no AWS in sight. */
export interface SettingsRepository {
  /** Every group item. One Query. */
  listGroups(): Promise<Item[]>;
  /** One group item, or null. One GetItem. */
  getGroup(group: string): Promise<Item | null>;
  /** The recipient-test marker, or null. One GetItem. */
  getRecipientsTest(): Promise<Item | null>;
  commit(steps: readonly SettingsWriteStep[]): Promise<void>;
}
