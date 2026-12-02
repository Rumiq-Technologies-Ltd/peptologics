import "server-only";

import { QueryCommand } from "@aws-sdk/lib-dynamodb";

import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import type { Item } from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import type { ActivityRepository } from "./activity.repository";

/** One Query per call on the month's partition (`AUDIT#<yyyy-mm>`). Never a Scan. */
export function createDynamoActivityRepository(): ActivityRepository {
  return {
    async queryMonth({ month, person, prefixes, startKey, limit }) {
      const names: Record<string, string> = {};
      const values: Record<string, unknown> = { ":pk": `AUDIT#${month}` };
      const filters: string[] = [];

      if (person) {
        names["#actor"] = "actor_email";
        values[":person"] = person;
        filters.push("contains(#actor, :person)");
      }
      if (prefixes?.length) {
        names["#action"] = "action";
        const any = prefixes.map((prefix, index) => {
          values[`:p${index}`] = prefix;
          return `begins_with(#action, :p${index})`;
        });
        filters.push(`(${any.join(" OR ")})`);
      }

      try {
        const page = await getDocumentClient().send(
          new QueryCommand({
            TableName: getTableName(),
            KeyConditionExpression: "PK = :pk",
            FilterExpression: filters.length ? filters.join(" AND ") : undefined,
            ExpressionAttributeNames: Object.keys(names).length ? names : undefined,
            ExpressionAttributeValues: values,
            ScanIndexForward: false,
            Limit: limit,
            ExclusiveStartKey: startKey,
          }),
        );
        return { items: (page.Items ?? []) as Item[], lastKey: page.LastEvaluatedKey };
      } catch (error) {
        throw toDatabaseError("activity.queryMonth", error);
      }
    },
  };
}
