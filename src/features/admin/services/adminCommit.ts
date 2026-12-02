import "server-only";

import {
  QueryCommand,
  TransactWriteCommand,
  type QueryCommandInput,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";

import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import { toDatabaseError } from "@/lib/dynamodb/errors";
import type { Item } from "@/lib/dynamodb/entities";

import { MAX_TRANSACTION_ITEMS, type AdminWriteStep } from "./adminCommit.types";

/**
 * The one place an admin change reaches DynamoDB as a transaction (products, orders, lab
 * reports). Each repository supplies its own conflict error and default conflict kind; the
 * transaction building, the size guard and the mapping of a failed condition to the step that
 * failed are shared. Persistence only: what a conflict means is the service's business.
 */

export interface CommitOptions<K extends string> {
  /** Names the operation in logs, for example `orderAdmin.commit`. */
  operation: string;
  /** What a failed condition means on a step that does not say. */
  defaultConflict: K;
  /** Builds the repository's own conflict error. */
  toConflict: (kind: K) => Error;
}

type TransactItem = NonNullable<TransactWriteCommandInput["TransactItems"]>[number];

function toTransactItem<K extends string>(step: AdminWriteStep<K>): TransactItem {
  const TableName = getTableName();

  if (step.kind === "check") {
    return {
      ConditionCheck: {
        TableName,
        Key: step.key,
        ConditionExpression: step.condition.expression,
        ExpressionAttributeNames: step.condition.names,
        ExpressionAttributeValues: step.condition.values,
      },
    };
  }

  if (step.kind === "delete") {
    return {
      Delete: {
        TableName,
        Key: step.key,
        ConditionExpression: step.condition?.expression,
        ExpressionAttributeNames: step.condition?.names,
        ExpressionAttributeValues: step.condition?.values,
      },
    };
  }

  if (step.kind === "update") {
    return {
      Update: {
        TableName,
        Key: step.key,
        UpdateExpression: step.update,
        ConditionExpression: step.condition?.expression,
        // The update's own names and values sit beside the condition's.
        ExpressionAttributeNames: mergeOrUndefined(step.names, step.condition?.names),
        ExpressionAttributeValues: mergeOrUndefined(step.values, step.condition?.values),
      },
    };
  }

  const condition = step.condition && {
    ConditionExpression: step.condition.expression,
    ExpressionAttributeNames: step.condition.names,
    ExpressionAttributeValues: step.condition.values,
  };

  return { Put: { TableName, Item: step.item, ...condition } };
}

function mergeOrUndefined<T>(
  a?: Record<string, T>,
  b?: Record<string, T>,
): Record<string, T> | undefined {
  return a || b ? { ...a, ...b } : undefined;
}

/** Maps a cancelled transaction to the first step whose condition failed. */
function conflictFrom<K extends string>(
  error: unknown,
  steps: readonly AdminWriteStep<K>[],
  options: CommitOptions<K>,
): Error | null {
  if (!(error instanceof Error) || error.name !== "TransactionCanceledException") return null;

  const reasons = (error as { CancellationReasons?: { Code?: string }[] }).CancellationReasons;
  const index = reasons?.findIndex((reason) => reason.Code === "ConditionalCheckFailed") ?? -1;
  if (index < 0) return null;

  return options.toConflict(steps[index]?.onConflict ?? options.defaultConflict);
}

/** Runs the steps as one all-or-nothing transaction. */
export async function commitAdminSteps<K extends string>(
  steps: readonly AdminWriteStep<K>[],
  options: CommitOptions<K>,
): Promise<void> {
  if (steps.length > MAX_TRANSACTION_ITEMS) {
    throw toDatabaseError(options.operation, new Error("Too many items in one change."));
  }

  try {
    await getDocumentClient().send(
      new TransactWriteCommand({ TransactItems: steps.map((step) => toTransactItem(step)) }),
    );
  } catch (error) {
    const conflict = conflictFrom(error, steps, options);
    if (conflict) throw conflict;
    throw toDatabaseError(options.operation, error);
  }
}

/** Follows `LastEvaluatedKey` until the Query is exhausted. */
export async function queryAllItems(input: QueryCommandInput): Promise<Item[]> {
  const client = getDocumentClient();
  const items: Item[] = [];
  let startKey: Record<string, unknown> | undefined;

  do {
    const page = await client.send(new QueryCommand({ ...input, ExclusiveStartKey: startKey }));
    items.push(...((page.Items ?? []) as Item[]));
    startKey = page.LastEvaluatedKey;
  } while (startKey);

  return items;
}
