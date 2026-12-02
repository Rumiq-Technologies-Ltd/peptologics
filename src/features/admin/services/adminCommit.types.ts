import type { Item } from "@/lib/dynamodb/entities";

/** Shapes shared by every admin repository's transaction. No AWS in here. */

/** DynamoDB's own limit on items in one transaction. */
export const MAX_TRANSACTION_ITEMS = 100;

/** The condition that guards a step. */
export interface StepCondition {
  expression: string;
  names?: Record<string, string>;
  values?: Record<string, unknown>;
}

/**
 * One write of a transaction. `K` is the repository's own set of conflict kinds. A step with no
 * `kind` is a put, which is what the product repository has always written.
 */
export type AdminWriteStep<K extends string> =
  | { kind?: "put"; item: Item; condition?: StepCondition; onConflict?: K }
  | {
      kind: "update";
      key: { PK: string; SK: string };
      update: string;
      names?: Record<string, string>;
      values?: Record<string, unknown>;
      condition?: StepCondition;
      onConflict?: K;
    }
  | {
      kind: "delete";
      key: { PK: string; SK: string };
      condition?: StepCondition;
      onConflict?: K;
    }
  | {
      kind: "check";
      key: { PK: string; SK: string };
      condition: StepCondition;
      onConflict?: K;
    };
