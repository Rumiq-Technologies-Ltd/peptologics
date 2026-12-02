import { describe, expect, it } from "vitest";

import { getPreviousReport, isLinkOnly, isPdf } from "@/features/coa/constants/coaEntry";
import { COA_LABS } from "@/features/coa/constants/labs";
import { TEST_COA_ENTRIES } from "@/test/fixtures/coaEntries";

describe("isPdf and isLinkOnly", () => {
  it("tells a PDF from an image by extension, in any case", () => {
    expect(isPdf("/coa/a.pdf")).toBe(true);
    expect(isPdf("/coa/a.PDF")).toBe(true);
    expect(isPdf("/coa/a.webp")).toBe(false);
  });

  it("calls an entry link-only when no current report has a hosted file", () => {
    expect(isLinkOnly({ current: [{ verification: null }] })).toBe(true);
    expect(isLinkOnly({ current: [{ verification: null, file: "/coa/a.pdf" }] })).toBe(false);
  });

  it("names a registered lab for every verifiable sample report", () => {
    for (const entry of Object.values(TEST_COA_ENTRIES)) {
      for (const report of entry.current) {
        if (report.verification) expect(Object.keys(COA_LABS)).toContain(report.verification.labId);
      }
    }
  });
});

describe("Previous certificate rule", () => {
  it("applies to a hosted Axiom report with a hosted Bioviridian previous one", () => {
    expect(getPreviousReport(TEST_COA_ENTRIES["ipamorelin-10mg"]!)?.verification?.labId).toBe(
      "bioviridian",
    );
    expect(getPreviousReport(TEST_COA_ENTRIES["tesamorelin-20mg"]!)?.label).toBe(
      "Previous certificate · 10 mg lot",
    );
  });

  it("never applies to link-only products, even with reports from two labs", () => {
    const linkOnly = TEST_COA_ENTRIES["pl3-30mg"]!;
    expect(new Set(linkOnly.current.map((r) => r.verification?.labId)).size).toBe(2);
    expect(getPreviousReport(linkOnly)).toBeNull();

    for (const entry of Object.values(TEST_COA_ENTRIES)) {
      if (isLinkOnly(entry)) expect(getPreviousReport(entry)).toBeNull();
    }
  });

  it("never applies unless the previous report is a hosted file from the other lab", () => {
    const hostedBioviridian = {
      verification: { labId: "bioviridian", reportId: "COA0099" },
    } as const;

    expect(
      getPreviousReport({
        current: [{ ...hostedBioviridian, file: "/coa/a.webp" }],
        previous: { ...hostedBioviridian, file: "/coa/b.webp" },
      }),
    ).toBeNull();
    expect(
      getPreviousReport({
        current: [{ ...hostedBioviridian, file: "/coa/a.webp" }],
        previous: { verification: { labId: "axiom", reportId: "AX-2026-0099-AAAA" } },
      }),
    ).toBeNull();
    expect(
      getPreviousReport({ current: [{ ...hostedBioviridian, file: "/coa/a.webp" }] }),
    ).toBeNull();
  });
});
