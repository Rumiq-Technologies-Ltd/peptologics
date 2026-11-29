import { describe, expect, it } from "vitest";

import { COA_ENTRIES } from "@/features/coa/constants/coaReports";
import { buildCoaEntry, type StoredCoaReport } from "@/features/coa/services/coaEntry.mapper";
import { LAB_CODE_PATTERNS } from "@/features/admin/lab-reports/utils/coaRules";
import type { Item } from "@/lib/dynamodb/entities";

import { buildCoaSeedPlan, seedReportId } from "./coaSeed";

const NOW = new Date("2026-11-30T00:00:00.000Z");
const ALL_IDS = new Map(Object.keys(COA_ENTRIES).map((slug) => [slug, `product-${slug}`]));

describe("seedReportId", () => {
  it("is stable, distinct per report, and a valid UUID", () => {
    expect(seedReportId("a-10mg", "current", 0)).toBe(seedReportId("a-10mg", "current", 0));
    expect(seedReportId("a-10mg", "current", 0)).not.toBe(seedReportId("a-10mg", "current", 1));
    expect(seedReportId("a-10mg", "current", 0)).not.toBe(seedReportId("a-10mg", "previous", 0));
    expect(seedReportId("a-10mg", "current", 0)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe("buildCoaSeedPlan", () => {
  const plan = buildCoaSeedPlan(COA_ENTRIES, ALL_IDS, NOW);

  it("writes one item per report in coaReports.ts, current and previous", () => {
    const expected = Object.values(COA_ENTRIES).reduce(
      (total, entry) => total + entry.current.length + (entry.previous ? 1 : 0),
      0,
    );
    expect(plan.reports).toHaveLength(expected);
    expect(plan.missingSlugs).toEqual([]);
  });

  it("copies every value unchanged, keeping existing files as /coa/ paths", () => {
    const files = plan.reports.flatMap((r) => (r.item.file ? [String(r.item.file)] : []));

    expect(files.length).toBe(13);
    for (const file of files) expect(file.startsWith("/coa/")).toBe(true);
    const ipa = plan.reports.find((r) => r.reportCode === "AX-2026-3736-HDRU");
    expect(ipa?.item).toMatchObject({
      lab_id: "axiom",
      lot: "IPA10-260201-010",
      purity: "99.88%",
      file: "/coa/AX-2026-3736-HDRU.pdf",
      role: "current",
      GSI1PK: "COAS",
      version: 1,
    });
  });

  it("stores a previous report with its label, and other-company reports with no lab or code", () => {
    const previous = plan.reports.filter((r) => r.item.role === "previous");
    expect(previous.map((r) => r.slug).sort()).toEqual(["ipamorelin-10mg", "tesamorelin-20mg"]);
    expect(previous.find((r) => r.slug === "tesamorelin-20mg")?.item.previous_label).toBe(
      "Previous certificate · 10 mg lot",
    );

    const other = plan.reports.filter((r) => r.labId === null);
    expect(other.map((r) => r.slug).sort()).toEqual(["nad-plus-500mg", "ss-31-10mg"]);
    for (const report of other) expect(report.item).not.toHaveProperty("report_code");
  });

  it("gives link-only products (pl3, pl2) no file", () => {
    for (const report of plan.reports.filter((r) => /^pl[23]-/.test(r.slug))) {
      expect(report.item).not.toHaveProperty("file");
    }
  });

  it("only seeds codes that match each lab's format", () => {
    for (const report of plan.reports) {
      if (report.labId && report.reportCode) {
        expect(
          LAB_CODE_PATTERNS[report.labId as "axiom" | "bioviridian"].test(report.reportCode),
        ).toBe(true);
      }
    }
  });

  it("reads back as the very same CoaLibrary shape for every product", () => {
    const byProduct = new Map<string, StoredCoaReport[]>();
    for (const { slug, item } of plan.reports) {
      const stored: StoredCoaReport = {
        id: String(item.id),
        labId: (item.lab_id as StoredCoaReport["labId"]) ?? null,
        reportCode: (item.report_code as string) ?? null,
        lot: (item.lot as string) ?? null,
        purity: (item.purity as string) ?? null,
        file: (item.file as string) ?? null,
        role: item.role as StoredCoaReport["role"],
        previousLabel: (item.previous_label as string) ?? null,
        createdAt: String(item.created_at),
      };
      byProduct.set(slug, [...(byProduct.get(slug) ?? []), stored]);
    }

    for (const slug of Object.keys(COA_ENTRIES)) {
      expect(buildCoaEntry(byProduct.get(slug) ?? []), slug).toEqual(COA_ENTRIES[slug]);
    }
  });

  it("skips a slug with no product and reports it", () => {
    const partial = new Map(ALL_IDS);
    partial.delete("mots-c-10mg");

    const result = buildCoaSeedPlan(COA_ENTRIES, partial, NOW);

    expect(result.missingSlugs).toEqual(["mots-c-10mg"]);
    expect(result.reports.some((r) => r.slug === "mots-c-10mg")).toBe(false);
  });

  it("is deterministic, so a second run finds the same keys", () => {
    const again = buildCoaSeedPlan(COA_ENTRIES, ALL_IDS, new Date("2027-01-01T00:00:00.000Z"));
    const keys = (items: { item: Item }[]) => items.map((r) => `${r.item.PK}|${r.item.SK}`);

    expect(keys(again.reports)).toEqual(keys(plan.reports));
  });
});
