import "server-only";

import { GetCommand } from "@aws-sdk/lib-dynamodb";

import { commitAdminSteps, queryAllItems as queryAll } from "@/features/admin/services/adminCommit";
import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import { CUSTOMERS_PARTITION, INDEX, keys, type Item } from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import {
  CustomerWriteConflict,
  type CustomerAdminRepository,
  type CustomerConflictKind,
} from "./customerAdmin.repository";

/**
 * Customer reads and writes for the admin. Persistence only: the rules live in the service.
 * No call here scans the table: every read is a Query on a key or an index.
 */
export function createDynamoCustomerAdminRepository(): CustomerAdminRepository {
  return {
    async listCustomers(): Promise<Item[]> {
      try {
        return await queryAll({
          TableName: getTableName(),
          IndexName: INDEX.primary,
          KeyConditionExpression: "GSI1PK = :pk",
          ExpressionAttributeValues: { ":pk": CUSTOMERS_PARTITION },
          ScanIndexForward: false,
        });
      } catch (error) {
        throw toDatabaseError("customerAdmin.listCustomers", error);
      }
    },

    async getPartition(customerId): Promise<Item[]> {
      try {
        return await queryAll({
          TableName: getTableName(),
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: { ":pk": keys.customer(customerId).PK },
          ConsistentRead: true,
        });
      } catch (error) {
        throw toDatabaseError("customerAdmin.getPartition", error);
      }
    },

    async getOrderPartition(orderId): Promise<Item[]> {
      try {
        return await queryAll({
          TableName: getTableName(),
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: { ":pk": keys.order(orderId).PK },
          ConsistentRead: true,
        });
      } catch (error) {
        throw toDatabaseError("customerAdmin.getOrderPartition", error);
      }
    },

    async getOrderItem(orderId): Promise<Item | null> {
      try {
        const result = await getDocumentClient().send(
          new GetCommand({
            TableName: getTableName(),
            Key: keys.order(orderId),
            ConsistentRead: true,
          }),
        );
        return (result.Item as Item | undefined) ?? null;
      } catch (error) {
        throw toDatabaseError("customerAdmin.getOrderItem", error);
      }
    },

    commit: (steps) =>
      commitAdminSteps<CustomerConflictKind>(steps, {
        operation: "customerAdmin.commit",
        defaultConflict: "version",
        toConflict: (kind) => new CustomerWriteConflict(kind),
      }),
  };
}
