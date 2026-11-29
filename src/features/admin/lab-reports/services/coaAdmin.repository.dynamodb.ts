import "server-only";

import { GetCommand } from "@aws-sdk/lib-dynamodb";

import { commitAdminSteps, queryAllItems } from "@/features/admin/services/adminCommit";
import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import {
  CATALOG_PARTITION,
  COA_REPORTS_PARTITION,
  COA_SK_PREFIX,
  INDEX,
  keys,
  type Item,
} from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import {
  CoaWriteConflict,
  type CoaAdminRepository,
  type CoaConflictKind,
} from "./coaAdmin.repository";

/**
 * Lab report reads and writes for the admin. Persistence only: the rules live in the service.
 * No call here scans the table: every read is a Query on a key or an index.
 */
export function createDynamoCoaAdminRepository(): CoaAdminRepository {
  return {
    async listProductItems(): Promise<Item[]> {
      try {
        return await queryAllItems({
          TableName: getTableName(),
          IndexName: INDEX.primary,
          KeyConditionExpression: "GSI1PK = :pk",
          ExpressionAttributeValues: { ":pk": CATALOG_PARTITION },
        });
      } catch (error) {
        throw toDatabaseError("coaAdmin.listProductItems", error);
      }
    },

    async getProductItem(productId): Promise<Item | null> {
      try {
        const result = await getDocumentClient().send(
          new GetCommand({ TableName: getTableName(), Key: keys.product(productId) }),
        );
        return (result.Item as Item | undefined) ?? null;
      } catch (error) {
        throw toDatabaseError("coaAdmin.getProductItem", error);
      }
    },

    async listReportItems(): Promise<Item[]> {
      try {
        return await queryAllItems({
          TableName: getTableName(),
          IndexName: INDEX.primary,
          KeyConditionExpression: "GSI1PK = :pk",
          ExpressionAttributeValues: { ":pk": COA_REPORTS_PARTITION },
        });
      } catch (error) {
        throw toDatabaseError("coaAdmin.listReportItems", error);
      }
    },

    async listProductReportItems(productId): Promise<Item[]> {
      try {
        return await queryAllItems({
          TableName: getTableName(),
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          ExpressionAttributeValues: {
            ":pk": keys.product(productId).PK,
            ":sk": COA_SK_PREFIX,
          },
        });
      } catch (error) {
        throw toDatabaseError("coaAdmin.listProductReportItems", error);
      }
    },

    commit: (steps) =>
      commitAdminSteps<CoaConflictKind>(steps, {
        operation: "coaAdmin.commit",
        defaultConflict: "version",
        toConflict: (kind) => new CoaWriteConflict(kind),
      }),
  };
}
