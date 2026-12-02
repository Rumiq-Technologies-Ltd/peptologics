import { describe, expect, it } from "vitest";

import type { AdminCustomerSummary } from "@/features/admin/customers/types";
import { CUSTOMER_CSV_HEADER, csvCell, customersToCsv } from "@/features/admin/customers/utils/csv";

const CUSTOMER: AdminCustomerSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Ada Example",
  email: "ada@example.com",
  phone: "5551234567",
  city: "Austin",
  state: "TX",
  country: "US",
  firstInquiryAt: "2026-11-01T00:00:00.000Z",
  lastInquiryAt: "2026-12-01T00:00:00.000Z",
  inquiryCount: 3,
  inquiredCents: 123456,
  completedCount: 1,
  completedCents: 5000,
  tags: ["repeat", "wholesale"],
};

describe("csvCell", () => {
  it.each(["=SUM(A1)", "+1 555", "-2", "@cmd", "\tTab", "\rCR"])(
    "keeps %j from running as a formula",
    (value) => {
      expect(csvCell(value).replace(/^"/, "").startsWith("'")).toBe(true);
    },
  );

  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell('a, "b"')).toBe('"a, ""b"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
  });

  it("leaves plain text and numbers alone", () => {
    expect(csvCell("Ada")).toBe("Ada");
    expect(csvCell(12)).toBe("12");
  });
});

describe("customersToCsv", () => {
  it("has exactly the agreed columns, in order", () => {
    const [header] = customersToCsv([]).split("\r\n");

    expect(header).toBe(CUSTOMER_CSV_HEADER.join(","));
    expect(header).toBe(
      "Name,Email,Phone,City,Country,Tags,Inquiries,Inquired total (USD),Completed orders,Completed total (USD),First inquiry,Last inquiry",
    );
  });

  it("writes one row per customer with dollar totals and ISO dates", () => {
    const [, row] = customersToCsv([CUSTOMER]).split("\r\n");

    expect(row).toBe(
      "Ada Example,ada@example.com,5551234567,Austin,US,repeat; wholesale,3,1234.56,1,50.00,2026-11-01T00:00:00.000Z,2026-12-01T00:00:00.000Z",
    );
  });

  it("never includes notes or the street address", () => {
    const csv = customersToCsv([
      { ...CUSTOMER, address: "1 Secret Street", notes: "private" } as AdminCustomerSummary,
    ]);

    expect(csv).not.toContain("Secret");
    expect(csv).not.toContain("private");
  });

  it("guards a name that starts like a formula", () => {
    const csv = customersToCsv([{ ...CUSTOMER, name: "=HYPERLINK(1)" }]);

    expect(csv).toContain("\r\n'=HYPERLINK(1),");
  });
});
