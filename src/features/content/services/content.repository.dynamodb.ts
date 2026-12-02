import "server-only";

import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

import { commitAdminSteps } from "@/features/admin/services/adminCommit";
import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import { CONTENT_SK_PREFIX, keys, type Item } from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import {
  ContentWriteConflict,
  type ContentConflictKind,
  type ContentRepository,
} from "./content.repository";

/**
 * Site content reads and writes. Persistence only. A page is one Query on its own partition (no
 * scan), and the public read leaves the history out so a page never downloads it.
 */
export function createDynamoContentRepository(): ContentRepository {
  return {
    async listPageItems(page): Promise<Item[]> {
      try {
        const result = await getDocumentClient().send(
          new QueryCommand({
            TableName: getTableName(),
            KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
            ExpressionAttributeValues: {
              ":pk": keys.contentSection(page, "x").PK,
              ":sk": CONTENT_SK_PREFIX,
            },
            ProjectionExpression: "SK, content, version, updated_at",
          }),
        );
        return (result.Items ?? []) as Item[];
      } catch (error) {
        throw toDatabaseError("content.listPageItems", error);
      }
    },

    async getSectionItem(page, section): Promise<Item | null> {
      try {
        const result = await getDocumentClient().send(
          new GetCommand({ TableName: getTableName(), Key: keys.contentSection(page, section) }),
        );
        return (result.Item as Item | undefined) ?? null;
      } catch (error) {
        throw toDatabaseError("content.getSectionItem", error);
      }
    },

    commit: (steps) =>
      commitAdminSteps<ContentConflictKind>(steps, {
        operation: "content.commit",
        defaultConflict: "version",
        toConflict: (kind) => new ContentWriteConflict(kind),
      }),
  };
}
