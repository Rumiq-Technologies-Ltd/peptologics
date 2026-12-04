import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/admin/customers/actions/customerActions", () => ({
  exportCustomersAction: vi.fn(),
}));

import { CustomersList } from "@/features/admin/customers/components/CustomersList";
import type { AdminCustomerSummary, CustomerListQuery } from "@/features/admin/customers/types";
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

function renderList(
  over: { canExport?: boolean; customers?: AdminCustomerSummary[]; query?: CustomerListQuery } = {},
) {
  return render(
    <CustomersList
      customers={over.customers ?? [CUSTOMER]}
      tags={["repeat", "wholesale"]}
      query={over.query ?? DEFAULT_CUSTOMER_QUERY}
      canExport={over.canExport ?? true}
    />,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("CustomersList", () => {
  it("opens each customer by id from the name, never by email, with both totals and tag pills", () => {
    renderList();

    const link = screen.getByRole("link", { name: "Ada Example" });
    expect(link).toHaveAttribute("href", `/admin/customers/${CUSTOMER.id}`);
    expect(link.getAttribute("href")).not.toContain("@");
    expect(link.className).toContain("after:absolute");
    expect(screen.getByText("$1,234.56")).toBeInTheDocument();
    expect(screen.getByText(/1 · \$50\.00/)).toBeInTheDocument();
    expect(screen.getByText("wholesale", { selector: "[data-slot=badge]" })).toBeInTheDocument();
  });

  it("right-aligns the numbers in the data font and shows the last inquiry with its exact time on hover", () => {
    renderList();

    const row = screen.getByRole("row", { name: /Ada Example/ });
    const cells = within(row).getAllByRole("cell");
    expect(cells[2]).toHaveTextContent("3");
    expect(cells[2].className).toContain("text-right");
    expect(cells[2].className).toContain("admin-data");
    const time = within(row).getByText(/ago|yesterday|just now|Dec|Nov/, { selector: "time" });
    expect(time).toHaveAttribute("datetime", CUSTOMER.lastInquiryAt);
    expect(time.getAttribute("title")).toContain("2026");
  });

  it("offers Export only to the Owner", () => {
    const { unmount } = renderList({ canExport: true });
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeInTheDocument();
    unmount();

    renderList({ canExport: false });
    expect(screen.queryByRole("button", { name: /export/i })).toBeNull();
  });

  it("applies the search after a pause, with no Apply button", async () => {
    renderList();

    await userEvent.type(screen.getByRole("searchbox", { name: "Search by name or email" }), "ada");

    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
    expect(router.replace).toHaveBeenCalledWith("/admin/customers?q=ada", { scroll: false });
    expect(screen.queryByRole("button", { name: /apply/i })).not.toBeInTheDocument();
  });

  it("applies the sort and the tag as soon as they are chosen", async () => {
    renderList();

    await userEvent.click(screen.getByRole("combobox", { name: "Sort by" }));
    await userEvent.click(await screen.findByRole("option", { name: /Inquired total/ }));
    expect(router.replace).toHaveBeenLastCalledWith("/admin/customers?sort=inquired", {
      scroll: false,
    });

    await userEvent.click(screen.getByRole("combobox", { name: "Tag" }));
    await userEvent.click(await screen.findByRole("option", { name: "wholesale" }));
    expect(router.replace).toHaveBeenLastCalledWith("/admin/customers?tag=wholesale", {
      scroll: false,
    });
  });

  it("applies the hidden-orders switch at once, and keeps the filter that is already set", async () => {
    renderList({ query: { ...DEFAULT_CUSTOMER_QUERY, tag: "repeat" } });

    expect(screen.getByRole("switch", { name: /only hidden orders/ })).not.toBeChecked();
    await userEvent.click(screen.getByRole("switch", { name: /only hidden orders/ }));

    expect(router.replace).toHaveBeenCalledWith("/admin/customers?tag=repeat&hidden=1", {
      scroll: false,
    });
  });

  it("says there are no customers yet, and that none match with a way to clear", () => {
    const { unmount } = renderList({ customers: [] });
    expect(screen.getByText("No customers yet")).toBeInTheDocument();
    unmount();

    renderList({ customers: [], query: { ...DEFAULT_CUSTOMER_QUERY, search: "zzz" } });
    expect(screen.getByText("No customers match")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/admin/customers",
    );
  });
});
