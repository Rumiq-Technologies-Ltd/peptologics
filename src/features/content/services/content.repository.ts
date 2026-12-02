import type { AdminWriteStep } from "@/features/admin/services/adminCommit.types";
import type { Item } from "@/lib/dynamodb/entities";

export type ContentConflictKind = "version";

export class ContentWriteConflict extends Error {
  constructor(readonly kind: ContentConflictKind = "version") {
    super(`Content write refused: ${kind}`);
    this.name = "ContentWriteConflict";
  }
}

export type ContentWriteStep = AdminWriteStep<ContentConflictKind>;

/** What the content services need from storage, with no AWS in sight. */
export interface ContentRepository {
  /** Every section item of a page, without its history. One Query. */
  listPageItems(page: string): Promise<Item[]>;
  /** One section item with its history, or null. One GetItem. */
  getSectionItem(page: string, section: string): Promise<Item | null>;
  commit(steps: readonly ContentWriteStep[]): Promise<void>;
}
