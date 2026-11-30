import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env.client", () => ({ mediaBaseUrl: "https://media.example.test" }));

import { coaReportInputSchema, previousLabelSchema, toFieldErrors } from "./coaReport.schema";

const UUID = "0b3e6b3a-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

const valid = {
  labId: "axiom",
  reportCode: "AX-2026-1759-FVQU",
  lot: "MOTSC10-260101-010",
  purity: "99.51%",
  file: "/coa/AX-2026-1759-FVQU.pdf",
} as const;

function errorsFor(value: unknown): Record<string, string[]> {
  const result = coaReportInputSchema.safeParse(value);
  return result.success ? {} : toFieldErrors(result.error);
}

describe("coaReportInputSchema", () => {
  it("accepts a verified report, a link-only one, and a media upload", () => {
    expect(coaReportInputSchema.safeParse(valid).success).toBe(true);
    expect(coaReportInputSchema.safeParse({ ...valid, file: undefined }).success).toBe(true);
    expect(
      coaReportInputSchema.safeParse({
        ...valid,
        file: `https://media.example.test/coa/${UUID}.pdf`,
      }).success,
    ).toBe(true);
  });

  it("keeps the code exactly as typed, apart from trimming", () => {
    const parsed = coaReportInputSchema.parse({ ...valid, reportCode: "  AX-2026-1759-FVQU  " });
    expect(parsed.reportCode).toBe("AX-2026-1759-FVQU");
  });

  it("refuses a code in the other lab's format, with an example", () => {
    expect(errorsFor({ ...valid, reportCode: "COA9409" }).reportCode?.[0]).toContain(
      "AX-2026-1759-FVQU",
    );
    expect(errorsFor({ ...valid, labId: "bioviridian" }).reportCode?.[0]).toContain("COA9409");
  });

  it("does not change a code's case to make it fit", () => {
    expect(errorsFor({ ...valid, reportCode: "ax-2026-1759-fvqu" }).reportCode).toBeDefined();
  });

  it("requires a code, lot and purity on a verified report", () => {
    const errors = errorsFor({ labId: "axiom" });
    expect(errors.reportCode).toBeDefined();
    expect(errors.lot).toBeDefined();
    expect(errors.purity).toBeDefined();
  });

  it("allows a report from another company only with a file and no code", () => {
    expect(
      coaReportInputSchema.safeParse({ labId: "other", file: "/coa/ss-31-10mg.jpg" }).success,
    ).toBe(true);
    expect(errorsFor({ labId: "other" }).file).toBeDefined();
    expect(
      errorsFor({ labId: "other", file: "/coa/a.jpg", reportCode: "COA9409" }).reportCode,
    ).toBeDefined();
  });

  it("refuses an unknown lab", () => {
    expect(errorsFor({ ...valid, labId: "nope" }).labId).toBeDefined();
  });

  it("refuses a purity that is not as the lab states it", () => {
    expect(errorsFor({ ...valid, purity: "99.888%" }).purity).toBeDefined();
    expect(errorsFor({ ...valid, purity: "101%" }).purity).toBeDefined();
    expect(
      errorsFor({ ...valid, purity: "99.78% (mean of the two components)" }).purity,
    ).toBeUndefined();
  });

  it("refuses 'accredited' and ISO/IEC 17025 in every text field", () => {
    expect(errorsFor({ ...valid, lot: "Accredited lot" }).lot).toBeDefined();
    expect(errorsFor({ ...valid, purity: "99.5% (ISO/IEC 17025)" }).purity).toBeDefined();
    expect(previousLabelSchema.safeParse("Accredited certificate").success).toBe(false);
  });

  it("refuses a file that is not a site path or a media upload", () => {
    expect(errorsFor({ ...valid, file: "https://evil.test/a.pdf" }).file).toBeDefined();
    expect(errorsFor({ ...valid, file: "/products/a.webp" }).file).toBeDefined();
  });
});

describe("previousLabelSchema", () => {
  it("is optional, trimmed, and at most 60 characters", () => {
    expect(previousLabelSchema.parse(undefined)).toBeUndefined();
    expect(previousLabelSchema.parse("  ")).toBeUndefined();
    expect(previousLabelSchema.parse(" Previous certificate · 10 mg lot ")).toBe(
      "Previous certificate · 10 mg lot",
    );
    expect(previousLabelSchema.safeParse("x".repeat(61)).success).toBe(false);
  });
});
