import { createHash } from "node:crypto";

import { buildCoaReportItem, type Item } from "../../../lib/dynamodb/entities.ts";
import type { CoaEntry, CoaReport } from "../constants/coaReports.ts";

/**
 * Turns `coaReports.ts` into DynamoDB lab-report items, unchanged (D42). Pure: the seed script
 * (`scripts/seed-coa-reports.ts`, run with plain Node) reads the table and writes; this decides what.
 *
 * Relative imports with extensions, no aliases and nothing server-only, because plain Node runs it.
 * Every value is copied as it is: the code exactly as typed, the file as its `/coa/...` path.
 */

export interface SeedReport {
  slug: string;
  reportId: string;
  labId: string | null;
  reportCode: string | null;
  item: Item;
}

export interface SeedPlan {
  reports: SeedReport[];
  /** Slugs in `coaReports.ts` that no product in the table has. Nothing is written for them. */
  missingSlugs: string[];
}

/** A stable RFC 4122 (version 5 layout) id, so running the seed twice finds what it wrote. */
export function seedReportId(slug: string, role: "current" | "previous", index: number): string {
  const hex = createHash("sha1").update(`coa-seed:${slug}:${role}:${index}`).digest("hex");
  const variant = ((Number.parseInt(hex[16] ?? "0", 16) & 0x3) | 0x8).toString(16);

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variant}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

export function buildCoaSeedPlan(
  entries: Readonly<Record<string, CoaEntry>>,
  productIdBySlug: ReadonlyMap<string, string>,
  now: Date,
): SeedPlan {
  const reports: SeedReport[] = [];
  const missingSlugs: string[] = [];
  let offset = 0;

  for (const [slug, entry] of Object.entries(entries)) {
    const productId = productIdBySlug.get(slug);
    if (!productId) {
      missingSlugs.push(slug);
      continue;
    }

    const add = (
      report: CoaReport,
      role: "current" | "previous",
      index: number,
      label?: string,
    ): void => {
      const reportId = seedReportId(slug, role, index);
      // One millisecond apart, so the reports of a product keep the order they have in the file.
      const stamp = new Date(now.getTime() + offset++).toISOString();

      reports.push({
        slug,
        reportId,
        labId: report.verification?.labId ?? null,
        reportCode: report.verification?.reportId ?? null,
        item: buildCoaReportItem({
          id: reportId,
          product_id: productId,
          lab_id: report.verification?.labId ?? null,
          report_code: report.verification?.reportId ?? null,
          lot: report.lot ?? null,
          purity: report.purity ?? null,
          file: report.file ?? null,
          role,
          previous_label: label ?? null,
          version: 1,
          created_at: stamp,
        }),
      });
    };

    entry.current.forEach((report, index) => add(report, "current", index));
    if (entry.previous) add(entry.previous, "previous", 0, entry.previous.label);
  }

  return { reports, missingSlugs };
}
