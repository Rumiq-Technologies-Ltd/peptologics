import "server-only";

import { GetCommand } from "@aws-sdk/lib-dynamodb";

import { commitAdminSteps, queryAllItems } from "@/features/admin/services/adminCommit";
import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import { DISCOUNTS_PARTITION, INDEX, keys, type Item } from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import {
  DiscountWriteConflict,
  type DiscountConflictKind,
  type DiscountRepository,
} from "./discount.repository";

/**
 * Discount reads and writes. Persistence only: the rules live in the services. No call here
 * scans the table: every read is a Query on the sparse index or a read by key.
 */
export function createDynamoDiscountRepository(): DiscountRepository {
  async function get(key: { PK: string; SK: string }, consistent = false): Promise<Item | null> {
    const result = await getDocumentClient().send(
      new GetCommand({ TableName: getTableName(), Key: key, ConsistentRead: consistent }),
    );
    return (result.Item as Item | undefined) ?? null;
  }

  return {
    async listItems(): Promise<Item[]> {
      try {
        return await queryAllItems({
          TableName: getTableName(),
          IndexName: INDEX.primary,
          KeyConditionExpression: "GSI1PK = :pk",
          ExpressionAttributeValues: { ":pk": DISCOUNTS_PARTITION },
        });
      } catch (error) {
        throw toDatabaseError("discounts.listItems", error);
      }
    },

    async getItem(id): Promise<Item | null> {
      try {
        return await get(keys.discount(id), true);
      } catch (error) {
        throw toDatabaseError("discounts.getItem", error);
      }
    },

    async getItemByCode(code): Promise<Item | null> {
      try {
        const guard = await get(keys.discountCode(code));
        const id = guard?.discount_id;
        return typeof id === "string" ? await get(keys.discount(id)) : null;
      } catch (error) {
        throw toDatabaseError("discounts.getItemByCode", error);
      }
    },

    async hasCustomerUsed(discountId, customerHash): Promise<boolean> {
      try {
        return (await get(keys.discountUse(discountId, customerHash), true)) !== null;
      } catch (error) {
        throw toDatabaseError("discounts.hasCustomerUsed", error);
      }
    },

    commit: (steps) =>
      commitAdminSteps<DiscountConflictKind>(steps, {
        operation: "discounts.commit",
        defaultConflict: "version",
        toConflict: (kind) => new DiscountWriteConflict(kind),
      }),
  };
}
