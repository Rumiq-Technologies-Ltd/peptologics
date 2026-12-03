import "server-only";

import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

import { getDocumentClient, getTableName } from "@/lib/dynamodb/client.server";
import { keys, type Item } from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import type {
  ActivityNameRepository,
  ActivityRepository,
  CoaReportLabel,
} from "./activity.repository";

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

/** A page shows at most 25 entries, so at most 25 reports are looked up. */
const MAX_REPORTS = 25;

/**
 * Names for the lab-report lines of one page: one GetItem by key per distinct report, in parallel
 * (the app role may not call BatchGetItem). Never a scan or a new index. A report that is not
 * found, such as one that no longer exists, is left out of the map.
 */
export function createDynamoActivityNameRepository(): ActivityNameRepository {
  return {
    async getReportLabels(reports) {
      const unique = [
        ...new Map(reports.map((r) => [`${r.productId}#${r.reportId}`, r])).values(),
      ].slice(0, MAX_REPORTS);
      const labels = new Map<string, CoaReportLabel>();
      if (unique.length === 0) return labels;

      try {
        const client = getDocumentClient();
        const found = await Promise.all(
          unique.map(async ({ productId, reportId }) => {
            const result = await client.send(
              new GetCommand({
                TableName: getTableName(),
                Key: keys.coaReport(productId, reportId),
                ProjectionExpression: "PK, SK, lab_id, report_code",
              }),
            );
            return [`${productId}#${reportId}`, result.Item as Item | undefined] as const;
          }),
        );
        for (const [key, item] of found) {
          if (!item) continue;
          labels.set(key, {
            labId: typeof item.lab_id === "string" ? item.lab_id : null,
            reportCode: typeof item.report_code === "string" ? item.report_code : null,
          });
        }
        return labels;
      } catch (error) {
        throw toDatabaseError("activity.getReportLabels", error);
      }
    },
  };
}
