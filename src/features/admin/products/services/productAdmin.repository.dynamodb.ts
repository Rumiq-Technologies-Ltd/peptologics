import "server-only";

import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

import { commitAdminSteps } from "@/features/admin/services/adminCommit";

import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import { CATALOG_PARTITION, INDEX, keys, type Item } from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import {
  ProductWriteConflict,
  type ConflictKind,
  type ProductAdminRepository,
} from "./productAdmin.repository";

/**
 * Product writes for the admin. Persistence only: the rules live in the service.
 *
 * Every change is one transaction holding the product, its slug guards and its audit item,
 * so a change can never exist without its log line, and a slug can never end up on two products.
 */

export function createDynamoProductAdminRepository(): ProductAdminRepository {
  return {
    async listItems(): Promise<Item[]> {
      const client = getDocumentClient();
      const items: Item[] = [];
      let startKey: Record<string, unknown> | undefined;

      try {
        do {
          const page = await client.send(
            new QueryCommand({
              TableName: getTableName(),
              IndexName: INDEX.primary,
              KeyConditionExpression: "GSI1PK = :pk",
              ExpressionAttributeValues: { ":pk": CATALOG_PARTITION },
              ExclusiveStartKey: startKey,
            }),
          );

          items.push(...((page.Items ?? []) as Item[]));
          startKey = page.LastEvaluatedKey;
        } while (startKey);
      } catch (error) {
        throw toDatabaseError("productAdmin.listItems", error);
      }

      return items;
    },

    async getItem(productId): Promise<Item | null> {
      try {
        const result = await getDocumentClient().send(
          new GetCommand({ TableName: getTableName(), Key: keys.product(productId) }),
        );
        return (result.Item as Item | undefined) ?? null;
      } catch (error) {
        throw toDatabaseError("productAdmin.getItem", error);
      }
    },

    commit: (steps) =>
      commitAdminSteps<ConflictKind>(steps, {
        operation: "productAdmin.commit",
        defaultConflict: "exists",
        toConflict: (kind) => new ProductWriteConflict(kind),
      }),
  };
}
