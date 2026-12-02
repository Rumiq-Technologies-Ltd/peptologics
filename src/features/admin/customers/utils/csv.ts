import type { AdminCustomerSummary } from "@/features/admin/customers/types";

/**
 * A cell that a spreadsheet would run as a formula starts with one of these (or a tab or a
 * carriage return, which some programs skip). A leading apostrophe keeps it as plain text.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

/** One CSV cell: formula-guarded, quoted when it holds a comma, a quote or a line break. */
export function csvCell(value: string | number): string {
  const text = String(value);
  const guarded = FORMULA_START.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export const CUSTOMER_CSV_HEADER = [
  "Name",
  "Email",
  "Phone",
  "City",
  "Country",
  "Tags",
  "Inquiries",
  "Inquired total (USD)",
  "Completed orders",
  "Completed total (USD)",
  "First inquiry",
  "Last inquiry",
] as const;

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * The customers export (D49): name, email, phone, city, country, tags, both totals and the first
 * and last inquiry. Never notes and never the street address.
 */
export function customersToCsv(customers: readonly AdminCustomerSummary[]): string {
  const rows = customers.map((customer) =>
    [
      customer.name,
      customer.email,
      customer.phone,
      customer.city,
      customer.country,
      customer.tags.join("; "),
      customer.inquiryCount,
      dollars(customer.inquiredCents),
      customer.completedCount,
      dollars(customer.completedCents),
      customer.firstInquiryAt,
      customer.lastInquiryAt,
    ]
      .map(csvCell)
      .join(","),
  );

  return [CUSTOMER_CSV_HEADER.map(csvCell).join(","), ...rows].join("\r\n") + "\r\n";
}
