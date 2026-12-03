import "server-only";

import { BatchGetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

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

/** The most keys one BatchGetItem takes. A page shows at most 25 entries, so one call is enough. */
const BATCH_LIMIT = 100;

/**
 * Names for the lab-report lines of one page: one BatchGetItem by key (never a scan or a new
 * index). Keys it did not return, such as a report that no longer exists, are left out.
 */
export function createDynamoActivityNameRepository(): ActivityNameRepository {
  return {
    async getReportLabels(reports) {
      const unique = [
        ...new Map(reports.map((r) => [`${r.productId}#${r.reportId}`, r])).values(),
      ].slice(0, BATCH_LIMIT);
      const labels = new Map<string, CoaReportLabel>();
      if (unique.length === 0) return labels;

      try {
        const result = await getDocumentClient().send(
          new BatchGetCommand({
            RequestItems: {
              [getTableName()]: {
                Keys: unique.map((r) => keys.coaReport(r.productId, r.reportId)),
                ProjectionExpression: "PK, SK, lab_id, report_code",
              },
            },
          }),
        );
        for (const item of (result.Responses?.[getTableName()] ?? []) as Item[]) {
          const productId = String(item.PK).replace(/^PRODUCT#/, "");
          const reportId = String(item.SK).replace(/^COA#/, "");
          labels.set(`${productId}#${reportId}`, {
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
