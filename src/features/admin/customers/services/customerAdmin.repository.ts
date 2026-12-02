import type { AdminWriteStep } from "@/features/admin/services/adminCommit.types";
import type { Item } from "@/lib/dynamodb/entities";

/** What the admin customer service needs from storage, with no AWS in sight. */

export type CustomerConflictKind = "version" | "missing";

export class CustomerWriteConflict extends Error {
  constructor(readonly kind: CustomerConflictKind) {
    super(`Customer write refused: ${kind}`);
    this.name = "CustomerWriteConflict";
  }
}

export type CustomerWriteStep = AdminWriteStep<CustomerConflictKind>;

export interface CustomerAdminRepository {
  /** Every customer item, newest last inquiry first: one Query on the `CUSTOMERS` partition. */
  listCustomers(): Promise<Item[]>;
  /** The customer's whole partition: its item and one link per order. */
  getPartition(customerId: string): Promise<Item[]>;
  /** One order's partition: the order, its lines, notifications and notes. */
  getOrderPartition(orderId: string): Promise<Item[]>;
  /** The order item alone, or null. */
  getOrderItem(orderId: string): Promise<Item | null>;
  commit(steps: readonly CustomerWriteStep[]): Promise<void>;
}
