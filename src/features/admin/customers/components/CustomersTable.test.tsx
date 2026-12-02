import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/admin/customers/actions/customerActions", () => ({
  exportCustomersAction: vi.fn(),
}));

import { CustomersTable } from "@/features/admin/customers/components/CustomersTable";
import type { AdminCustomerSummary } from "@/features/admin/customers/types";
import { DEFAULT_CUSTOMER_QUERY } from "@/features/admin/customers/utils/customerList";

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
  tags: ["wholesale"],
};

function renderTable(over: { canExport?: boolean; customers?: AdminCustomerSummary[] } = {}) {
  return render(
    <CustomersTable
      customers={over.customers ?? [CUSTOMER]}
      tags={["wholesale"]}
      query={DEFAULT_CUSTOMER_QUERY}
      canExport={over.canExport ?? true}
    />,
  );
}

describe("CustomersTable", () => {
  it("links each customer by id, never by email, and shows both totals and tags", () => {
    renderTable();

    const link = screen.getByRole("link", { name: "Ada Example" });
    expect(link).toHaveAttribute("href", `/admin/customers/${CUSTOMER.id}`);
    expect(link.getAttribute("href")).not.toContain("@");
    expect(screen.getByText("$1,234.56")).toBeInTheDocument();
    expect(screen.getByText(/1 · \$50\.00/)).toBeInTheDocument();
    expect(screen.getByText("wholesale", { selector: "[data-slot=badge]" })).toBeInTheDocument();
  });

  it("offers Export only to the Owner", () => {
    const { unmount } = renderTable({ canExport: true });
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeInTheDocument();
    unmount();

    renderTable({ canExport: false });
    expect(screen.queryByRole("button", { name: /export/i })).toBeNull();
  });

  it("filters by a plain form, with the hidden-only choice off by default", () => {
    renderTable();

    expect(screen.getByLabelText("Search")).toHaveAttribute("name", "q");
    expect(screen.getByLabelText("Show customers with only hidden orders")).not.toBeChecked();
  });

  it("has an intentional empty state", () => {
    renderTable({ customers: [] });

    expect(screen.getByText("No customers yet.")).toBeInTheDocument();
  });
});
