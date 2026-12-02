import "server-only";

import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

import { commitAdminSteps } from "@/features/admin/services/adminCommit";
import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import { keys, SETTINGS_SK_PREFIX, type Item } from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import {
  SettingsWriteConflict,
  type SettingsConflictKind,
  type SettingsRepository,
} from "./settings.repository";

/** Settings reads and writes. Persistence only. Never a scan: one Query or one GetItem. */
export function createDynamoSettingsRepository(): SettingsRepository {
  async function getOne(operation: string, key: { PK: string; SK: string }): Promise<Item | null> {
    try {
      const result = await getDocumentClient().send(
        new GetCommand({ TableName: getTableName(), Key: key }),
      );
      return (result.Item as Item | undefined) ?? null;
    } catch (error) {
      throw toDatabaseError(operation, error);
    }
  }

  return {
    async listGroups(): Promise<Item[]> {
      try {
        const result = await getDocumentClient().send(
          new QueryCommand({
            TableName: getTableName(),
            KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
            ExpressionAttributeValues: {
              ":pk": keys.settingsGroup("x").PK,
              ":sk": SETTINGS_SK_PREFIX,
            },
          }),
        );
        return (result.Items ?? []) as Item[];
      } catch (error) {
        throw toDatabaseError("settings.listGroups", error);
      }
    },

    getGroup: (group) => getOne("settings.getGroup", keys.settingsGroup(group)),
    getRecipientsTest: () => getOne("settings.getRecipientsTest", keys.settingsRecipientsTest),

    commit: (steps) =>
      commitAdminSteps<SettingsConflictKind>(steps, {
        operation: "settings.commit",
        defaultConflict: "version",
        toConflict: (kind) => new SettingsWriteConflict(kind),
      }),
  };
}
