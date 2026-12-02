import type { AdminWriteStep } from "@/features/admin/services/adminCommit.types";
import type { Item } from "@/lib/dynamodb/entities";

/** What the admin order service needs from storage, with no AWS in sight. */

export type OrderConflictKind = "version" | "missing" | "customer";

export class OrderWriteConflict extends Error {
  constructor(readonly kind: OrderConflictKind) {
    super(`Order write refused: ${kind}`);
    this.name = "OrderWriteConflict";
  }
}

export type { StepCondition } from "@/features/admin/services/adminCommit.types";

/** One write of the transaction. Orders change by update, so a concurrent email result is never overwritten. */
export type OrderWriteStep = AdminWriteStep<OrderConflictKind> & {
  kind: "put" | "update" | "check";
};

export { MAX_TRANSACTION_ITEMS } from "@/features/admin/services/adminCommit.types";

export interface OrderAdminRepository {
  /** Every order filed under one UTC month (`yyyy-mm`), newest first. */
  listMonth(month: string): Promise<Item[]>;
  /** Every notification still pending or failed, across all orders. */
  listOpenNotifications(): Promise<Item[]>;
  /** The order with this number, or null. */
  findOrderByNumber(orderNumber: string): Promise<Item | null>;
  /** The order item alone, or null. */
  getOrderItem(orderId: string): Promise<Item | null>;
  /** Every item in one order's partition: the order, its lines, notifications and notes. */
  getOrderPartition(orderId: string): Promise<Item[]>;
  /** Orders in the month that are `new` and not hidden. */
  countNewInMonth(month: string): Promise<number>;
  commit(steps: readonly OrderWriteStep[]): Promise<void>;
}
