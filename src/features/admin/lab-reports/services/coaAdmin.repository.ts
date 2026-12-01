import type { AdminWriteStep } from "@/features/admin/services/adminCommit.types";
import type { Item } from "@/lib/dynamodb/entities";

/** What the admin lab-report service needs from storage, with no AWS in sight. */

export type CoaConflictKind = "version" | "exists" | "missing";

export class CoaWriteConflict extends Error {
  constructor(readonly kind: CoaConflictKind) {
    super(`Lab report write refused: ${kind}`);
    this.name = "CoaWriteConflict";
  }
}

export type CoaWriteStep = AdminWriteStep<CoaConflictKind>;

export interface CoaAdminRepository {
  /** Every product, in shop order. One Query on the catalog index. */
  listProductItems(): Promise<Item[]>;
  /** One product, or null. */
  getProductItem(productId: string): Promise<Item | null>;
  /** Every lab report of every product. One Query on the sparse `COAS` partition. */
  listReportItems(): Promise<Item[]>;
  /** Every lab report of one product. One Query on the product's partition. */
  listProductReportItems(productId: string): Promise<Item[]>;
  commit(steps: readonly CoaWriteStep[]): Promise<void>;
}
