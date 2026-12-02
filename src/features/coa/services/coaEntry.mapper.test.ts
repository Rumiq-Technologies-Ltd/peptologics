import { describe, expect, it } from "vitest";

import { getPreviousReport } from "@/features/coa/constants/coaEntry";
import { TEST_COA_ENTRIES } from "@/test/fixtures/coaEntries";
import { buildCoaEntry, type StoredCoaReport } from "./coaEntry.mapper";

function stored(over: Partial<StoredCoaReport> = {}): StoredCoaReport {
  return {
    id: "r1",
    labId: "axiom",
    reportCode: "AX-2026-0001-AAAA",
    lot: "L1",
    purity: "99.51%",
    file: "/coa/a.pdf",
    role: "current",
    previousLabel: null,
    createdAt: "2026-11-29T00:00:00.000Z",
    ...over,
  };
}

describe("buildCoaEntry", () => {
  it("is null when there is no current report", () => {
    expect(buildCoaEntry([])).toBeNull();
    expect(buildCoaEntry([stored({ role: "archived" })])).toBeNull();
    expect(buildCoaEntry([stored({ role: "previous" })])).toBeNull();
  });

  it("builds the entry the library renders", () => {
    expect(buildCoaEntry([stored()])).toEqual({
      current: [
        {
          verification: { labId: "axiom", reportId: "AX-2026-0001-AAAA" },
          lot: "L1",
          purity: "99.51%",
          file: "/coa/a.pdf",
        },
      ],
    });
  });

  it("maps a report with no lab to a null verification, and omits what is absent", () => {
    const entry = buildCoaEntry([
      stored({ labId: null, reportCode: null, lot: null, purity: null, file: "/coa/x.jpg" }),
    ]);
    expect(entry?.current[0]).toEqual({ verification: null, file: "/coa/x.jpg" });
  });

  it("keeps current reports in the order they were added", () => {
    const entry = buildCoaEntry([
      stored({
        id: "b",
        reportCode: "COA0001",
        labId: "bioviridian",
        createdAt: "2026-11-29T00:00:00.002Z",
      }),
      stored({ id: "a", createdAt: "2026-11-29T00:00:00.001Z" }),
    ]);
    expect(entry?.current.map((r) => r.verification?.reportId)).toEqual([
      "AX-2026-0001-AAAA",
      "COA0001",
    ]);
  });

  it("carries the previous report with its label, and ignores archived ones", () => {
    const entry = buildCoaEntry([
      stored(),
      stored({
        id: "p",
        role: "previous",
        labId: "bioviridian",
        reportCode: "COA0009",
        previousLabel: "Older lot",
      }),
      stored({ id: "x", role: "archived", reportCode: "AX-2026-0000-AAAA" }),
    ]);
    expect(entry?.previous).toMatchObject({
      verification: { reportId: "COA0009" },
      label: "Older lot",
    });
    expect(entry?.current).toHaveLength(1);
  });
});

describe("round trip of sample COAs", () => {
  /** Stores each entry the way the admin does, and reads it back. */
  function roundTrip(slug: string): ReturnType<typeof buildCoaEntry> {
    const entry = TEST_COA_ENTRIES[slug]!;
    const reports: StoredCoaReport[] = [
      ...entry.current.map((report, index) => toStored(slug, report, "current", index)),
      ...(entry.previous
        ? [toStored(slug, entry.previous, "previous", 99, entry.previous.label)]
        : []),
    ];
    return buildCoaEntry(reports);
  }

  function toStored(
    slug: string,
    report: (typeof TEST_COA_ENTRIES)[string]["current"][number],
    role: "current" | "previous",
    index: number,
    label?: string,
  ): StoredCoaReport {
    return {
      id: `${slug}-${index}`,
      labId: report.verification?.labId ?? null,
      reportCode: report.verification?.reportId ?? null,
      lot: report.lot ?? null,
      purity: report.purity ?? null,
      file: report.file ?? null,
      role,
      previousLabel: label ?? null,
      createdAt: new Date(Date.UTC(2026, 10, 29, 0, 0, 0, index)).toISOString(),
    };
  }

  it.each(Object.keys(TEST_COA_ENTRIES))(
    "gives %s exactly the CoaLibrary shape it has today",
    (slug) => {
      expect(roundTrip(slug)).toEqual(TEST_COA_ENTRIES[slug]);
    },
  );

  it("keeps the Previous certificate rule's answer for every product", () => {
    for (const slug of Object.keys(TEST_COA_ENTRIES)) {
      const before = getPreviousReport(TEST_COA_ENTRIES[slug]!);
      const after = getPreviousReport(roundTrip(slug)!);
      expect(after).toEqual(before);
    }
  });
});
