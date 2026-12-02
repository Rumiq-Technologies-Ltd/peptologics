import { describe, expect, it } from "vitest";

import { TEST_COA_ENTRIES } from "@/test/fixtures/coaEntries";
import {
  claimsAccreditation,
  hasPdfSignature,
  isCoaFileReference,
  isLinkOnlySlug,
  isValidLabCode,
  isValidPurity,
  maxBytesFor,
} from "./coaRules";

const MEDIA = "https://media.example.test";
const UUID = "0b3e6b3a-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

describe("lab code patterns", () => {
  const reports = Object.values(TEST_COA_ENTRIES).flatMap((entry) => [
    ...entry.current,
    ...(entry.previous ? [entry.previous] : []),
  ]);

  it("accept every sample code for its own lab", () => {
    const verified = reports.flatMap((report) =>
      report.verification ? [report.verification] : [],
    );

    expect(verified.length).toBeGreaterThan(10);
    for (const { labId, reportId } of verified) {
      expect(isValidLabCode(labId, reportId), `${labId} ${reportId}`).toBe(true);
    }
  });

  it("refuse one lab's code on the other lab", () => {
    expect(isValidLabCode("axiom", "COA0009")).toBe(false);
    expect(isValidLabCode("bioviridian", "AX-2026-0001-AAAA")).toBe(false);
  });

  it("refuse near misses", () => {
    for (const code of [
      "ax-2026-1759-fvqu",
      "AX-2026-1759-FVQ",
      "AX-2026-0001-AAAA ",
      "AX202617 59",
      "",
    ]) {
      expect(isValidLabCode("axiom", code), code).toBe(false);
    }
    for (const code of ["COA940", "COA00090", "coa9409", "COA 9409", "COA0009x"]) {
      expect(isValidLabCode("bioviridian", code), code).toBe(false);
    }
  });
});

describe("purity", () => {
  it("accepts every sample purity, as the lab states it", () => {
    const purities = Object.values(TEST_COA_ENTRIES)
      .flatMap((entry) => [...entry.current, ...(entry.previous ? [entry.previous] : [])])
      .flatMap((report) => (report.purity ? [report.purity] : []));

    expect(purities.length).toBeGreaterThan(10);
    for (const purity of purities) expect(isValidPurity(purity), purity).toBe(true);
  });

  it.each(["99.88%", "100%", "100.00%", "0%", "5.5%", "99.78% (mean of the two components)"])(
    "accepts %s",
    (value) => expect(isValidPurity(value)).toBe(true),
  );

  it.each([
    "99.88",
    "100.01%",
    "101%",
    "99.888%",
    "-1%",
    "99,5%",
    " 99%",
    "99% (a) (b)",
    "99%()",
    "",
  ])("refuses %j", (value) => expect(isValidPurity(value)).toBe(false));

  it("refuses more than 80 characters", () => {
    expect(isValidPurity(`99.5% (${"x".repeat(80)})`)).toBe(false);
  });
});

describe("accreditation claims", () => {
  it.each([
    "Accredited lab",
    "fully ACCREDITED",
    "accreditation pending",
    "ISO/IEC 17025",
    "ISO 17025",
  ])("refuses %j", (value) => expect(claimsAccreditation(value)).toBe(true));

  it("allows ordinary text", () => {
    expect(claimsAccreditation("Previous certificate · 10 mg lot")).toBe(false);
  });
});

describe("link-only products", () => {
  it("are pl3-*, pl2-* and elora-* slugs", () => {
    expect(isLinkOnlySlug("pl3-10mg")).toBe(true);
    expect(isLinkOnlySlug("pl3-30mg")).toBe(true);
    expect(isLinkOnlySlug("pl2-30mg")).toBe(true);
    expect(isLinkOnlySlug("elora-5mg")).toBe(true);
    expect(isLinkOnlySlug("ipamorelin-10mg")).toBe(false);
    expect(isLinkOnlySlug("xpl3-10mg")).toBe(false);
    expect(isLinkOnlySlug("xelora-5mg")).toBe(false);
  });
});

describe("file references", () => {
  it("accepts every sample file as a site path", () => {
    const files = Object.values(TEST_COA_ENTRIES)
      .flatMap((entry) => [...entry.current, ...(entry.previous ? [entry.previous] : [])])
      .flatMap((report) => (report.file ? [report.file] : []));

    // public/coa holds 15 files; two are not referenced by any entry today.
    expect(files).toHaveLength(13);
    for (const file of files) expect(isCoaFileReference(file, undefined), file).toBe(true);
  });

  it("accepts an upload under the media address, and nothing else", () => {
    expect(isCoaFileReference(`${MEDIA}/coa/${UUID}.pdf`, MEDIA)).toBe(true);
    expect(isCoaFileReference(`${MEDIA}/coa/${UUID}.webp`, MEDIA)).toBe(true);
    expect(isCoaFileReference(`${MEDIA}/coa/${UUID}.pdf`, undefined)).toBe(false);
    expect(isCoaFileReference(`${MEDIA}/coa/${UUID}.exe`, MEDIA)).toBe(false);
    expect(isCoaFileReference(`${MEDIA}/products/${UUID}.webp`, MEDIA)).toBe(false);
    expect(isCoaFileReference(`https://evil.test/coa/${UUID}.pdf`, MEDIA)).toBe(false);
    expect(isCoaFileReference(`//evil.test/coa/a.pdf`, MEDIA)).toBe(false);
    expect(isCoaFileReference("/coa/../secret", MEDIA)).toBe(false);
    expect(isCoaFileReference("/coa/a/b.pdf", MEDIA)).toBe(false);
    expect(isCoaFileReference("/products/a.webp", MEDIA)).toBe(false);
  });
});

describe("upload limits", () => {
  it("caps a PDF at 10 MB and an image at 20 MB", () => {
    expect(maxBytesFor("application/pdf")).toBe(10 * 1024 * 1024);
    expect(maxBytesFor("image/png")).toBe(20 * 1024 * 1024);
  });

  it("recognises a PDF by its first bytes", () => {
    expect(hasPdfSignature(Buffer.from("%PDF-1.7\n..."))).toBe(true);
    expect(hasPdfSignature(Buffer.from("<html>%PDF-"))).toBe(false);
    expect(hasPdfSignature(Buffer.from("%PD"))).toBe(false);
  });
});
