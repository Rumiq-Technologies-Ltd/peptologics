import "server-only";

import { queryAllItems } from "@/features/admin/services/adminCommit";
import { buildCoaEntry, type StoredCoaReport } from "@/features/coa/services/coaEntry.mapper";
import type { CoaEntry } from "@/features/coa/constants/coaReports";
import type { CoaLabId } from "@/features/coa/constants/labs";
import { getTableName } from "@/lib/dynamodb/client.server";
import { COA_REPORTS_PARTITION, INDEX, type Item } from "@/lib/dynamodb/entities";
import { toDatabaseError } from "@/lib/dynamodb/errors";

import type { CoaRepository } from "./coa.repository";

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function toStored(item: Item): StoredCoaReport & { productId: string } {
  const role = item.role === "current" || item.role === "previous" ? item.role : "archived";

  return {
    id: String(item.id),
    productId: String(item.product_id),
    labId: text(item.lab_id) as CoaLabId | null,
    reportCode: text(item.report_code),
    lot: text(item.lot),
    purity: text(item.purity),
    file: text(item.file),
    role,
    previousLabel: text(item.previous_label),
    createdAt: typeof item.created_at === "string" ? item.created_at : "",
  };
}

/** Every lab report in one Query on the sparse `COAS` partition (no Scan), grouped by product. */
export function createDynamoCoaRepository(): CoaRepository {
  return {
    async getEntriesBySlug(products): Promise<Record<string, CoaEntry>> {
      let items: Item[];

      try {
        items = await queryAllItems({
          TableName: getTableName(),
          IndexName: INDEX.primary,
          KeyConditionExpression: "GSI1PK = :pk",
          ExpressionAttributeValues: { ":pk": COA_REPORTS_PARTITION },
        });
      } catch (error) {
        throw toDatabaseError("coa.getEntriesBySlug", error);
      }

      const byProduct = new Map<string, StoredCoaReport[]>();
      for (const report of items.map(toStored)) {
        byProduct.set(report.productId, [...(byProduct.get(report.productId) ?? []), report]);
      }

      // Joined to the catalog by product id, so a slug rename never orphans a report.
      const entries: Record<string, CoaEntry> = {};
      for (const product of products) {
        const entry = buildCoaEntry(byProduct.get(product.id) ?? []);
        if (entry) entries[product.slug] = entry;
      }

      return entries;
    },
  };
}
