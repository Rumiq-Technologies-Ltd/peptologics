import "server-only";

import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

import { commitAdminSteps, queryAllItems as queryAll } from "@/features/admin/services/adminCommit";
import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import {
  INDEX,
  OPEN_NOTIFICATIONS_PARTITION,
  keys,
  orderNumberPartition,
  type Item,
} from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import {
  OrderWriteConflict,
  type OrderAdminRepository,
  type OrderConflictKind,
} from "./orderAdmin.repository";

/**
 * Order reads and writes for the admin. Persistence only: the rules live in the service.
 * No call here scans the table: every read is a Query on a key or an index.
 */

export function createDynamoOrderAdminRepository(): OrderAdminRepository {
  return {
    async listMonth(month): Promise<Item[]> {
      try {
        return await queryAll({
          TableName: getTableName(),
          IndexName: INDEX.primary,
          KeyConditionExpression: "GSI1PK = :pk",
          ExpressionAttributeValues: { ":pk": `ORDERS#${month}` },
          ScanIndexForward: false,
        });
      } catch (error) {
        throw toDatabaseError("orderAdmin.listMonth", error);
      }
    },

    async listOpenNotifications(): Promise<Item[]> {
      try {
        return await queryAll({
          TableName: getTableName(),
          IndexName: INDEX.openNotifications,
          KeyConditionExpression: "GSI3PK = :pk",
          ExpressionAttributeValues: { ":pk": OPEN_NOTIFICATIONS_PARTITION },
        });
      } catch (error) {
        throw toDatabaseError("orderAdmin.listOpenNotifications", error);
      }
    },

    async findOrderByNumber(orderNumber): Promise<Item | null> {
      try {
        const items = await queryAll({
          TableName: getTableName(),
          IndexName: INDEX.slug,
          KeyConditionExpression: "GSI2PK = :pk",
          ExpressionAttributeValues: { ":pk": orderNumberPartition(orderNumber) },
        });
        return items[0] ?? null;
      } catch (error) {
        throw toDatabaseError("orderAdmin.findOrderByNumber", error);
      }
    },

    async getOrderItem(orderId): Promise<Item | null> {
      try {
        const result = await getDocumentClient().send(
          new GetCommand({ TableName: getTableName(), Key: keys.order(orderId) }),
        );
        return (result.Item as Item | undefined) ?? null;
      } catch (error) {
        throw toDatabaseError("orderAdmin.getOrderItem", error);
      }
    },

    async getOrderPartition(orderId): Promise<Item[]> {
      try {
        return await queryAll({
          TableName: getTableName(),
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: { ":pk": keys.order(orderId).PK },
        });
      } catch (error) {
        throw toDatabaseError("orderAdmin.getOrderPartition", error);
      }
    },

    async countNewInMonth(month): Promise<number> {
      const client = getDocumentClient();
      let total = 0;
      let startKey: Record<string, unknown> | undefined;

      try {
        do {
          const page = await client.send(
            new QueryCommand({
              TableName: getTableName(),
              IndexName: INDEX.primary,
              KeyConditionExpression: "GSI1PK = :pk",
              FilterExpression: "#s = :new AND attribute_not_exists(deleted_at)",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: { ":pk": `ORDERS#${month}`, ":new": "new" },
              Select: "COUNT",
              ExclusiveStartKey: startKey,
            }),
          );
          total += page.Count ?? 0;
          startKey = page.LastEvaluatedKey;
        } while (startKey);
      } catch (error) {
        throw toDatabaseError("orderAdmin.countNewInMonth", error);
      }

      return total;
    },

    commit: (steps) =>
      commitAdminSteps<OrderConflictKind>(steps, {
        operation: "orderAdmin.commit",
        defaultConflict: "version",
        toConflict: (kind) => new OrderWriteConflict(kind),
      }),
  };
}
