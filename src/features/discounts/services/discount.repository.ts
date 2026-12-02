import type { AdminWriteStep } from "@/features/admin/services/adminCommit.types";
import type { Item } from "@/lib/dynamodb/entities";

/** What the discount services need from storage, with no AWS in sight. */

export type DiscountConflictKind = "version" | "code_taken" | "missing";

export class DiscountWriteConflict extends Error {
  constructor(readonly kind: DiscountConflictKind) {
    super(`Discount write refused: ${kind}`);
    this.name = "DiscountWriteConflict";
  }
}

export type DiscountWriteStep = AdminWriteStep<DiscountConflictKind>;

export interface DiscountRepository {
  /** Every discount. One Query on the sparse `DISCOUNTS` partition. */
  listItems(): Promise<Item[]>;
  getItem(id: string): Promise<Item | null>;
  /** The discount that owns a canonical code, or null. A read by key, never a Scan. */
  getItemByCode(code: string): Promise<Item | null>;
  /** True when this customer hash already used the discount (strongly consistent). */
  hasCustomerUsed(discountId: string, customerHash: string): Promise<boolean>;
  commit(steps: readonly DiscountWriteStep[]): Promise<void>;
}
