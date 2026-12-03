import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { OrdersList } from "./OrdersList";
import type { AdminOrderSummary } from "@/features/admin/orders/types";
import type { OrdersQuery } from "@/features/admin/orders/utils/orderList";

function order(n: number, over: Partial<AdminOrderSummary> = {}): AdminOrderSummary {
  return {
    id: `id-${n}`,
    orderNumber: `PL-00100${n}`,
    createdAt: "2026-11-20T10:00:00.000Z",
    customerName: `Customer ${n}`,
    email: `customer${n}@example.com`,
    itemCount: n,
    totalCents: 10000 * n,
    status: "new",
    deletedAt: null,
    emailProblem: false,
    ...over,
  };
}

const ORDERS = [
  order(1),
  order(2, { status: "contacted" }),
  order(3, { status: "completed", emailProblem: true }),
  order(4, { deletedAt: "2026-11-21T00:00:00.000Z" }),
];

const BASE: OrdersQuery = { status: "all", search: "", showHidden: false, months: 1 };

function renderList(query: Partial<OrdersQuery> = {}, orders = ORDERS) {
  return render(<OrdersList orders={orders} query={{ ...BASE, ...query }} />);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe("OrdersList", () => {
  it("shows the tabs with counts for the loaded period, leaving hidden orders out", () => {
    renderList();
    const tabs = within(screen.getByRole("navigation", { name: "Order status" }));

    expect(tabs.getByRole("link", { name: /^All\s*3$/ })).toHaveAttribute("href", "/admin/orders");
    expect(tabs.getByRole("link", { name: /^New\s*1$/ })).toHaveAttribute(
      "href",
      "/admin/orders?status=new",
    );
    expect(tabs.getByRole("link", { name: /^Cancelled\s*0$/ })).toBeInTheDocument();
  });

  it("marks the current tab and filters the rows by it", () => {
    renderList({ status: "contacted" });

    expect(screen.getByRole("link", { name: /^Contacted/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByText("PL-001002")).toBeInTheDocument();
    expect(screen.queryByText("PL-001001")).toBeNull();
  });

  it("says how many orders it shows and from which period", () => {
    renderList({ months: 3 });
    expect(
      screen.getByText(/Showing 3 orders from the last 3 months\. Search covers this period\./),
    ).toBeInTheDocument();
  });

  it("uses the singular for one order", () => {
    renderList({ status: "completed" });
    expect(screen.getByText(/Showing 1 order from this month\./)).toBeInTheDocument();
  });

  it("opens the order from the order number link, one link per row", () => {
    renderList();
    expect(screen.getByRole("link", { name: "PL-001001" })).toHaveAttribute(
      "href",
      "/admin/orders/PL-001001",
    );
  });

  it("shows the customer's email under their name and flags an email problem", () => {
    renderList();
    expect(screen.getByText("customer3@example.com")).toBeInTheDocument();
    expect(screen.getAllByText("Email problem")).toHaveLength(1);
  });

  it("shows hidden orders muted with a Hidden badge only when asked", () => {
    renderList({ showHidden: true });
    const row = screen.getByRole("link", { name: "PL-001004" }).closest("tr")!;
    expect(within(row).getByText("Hidden")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /Show hidden/ })).toBeChecked();
  });

  it("writes the hidden switch and the period to the address", async () => {
    renderList({ status: "new", months: 3 });

    await userEvent.click(screen.getByRole("switch", { name: /Show hidden/ }));
    expect(router.replace).toHaveBeenCalledWith("/admin/orders?status=new&months=3&hidden=1", {
      scroll: false,
    });

    await userEvent.click(screen.getByRole("combobox", { name: "Period" }));
    await userEvent.click(await screen.findByRole("option", { name: "Last 12 months" }));
    expect(router.replace).toHaveBeenLastCalledWith("/admin/orders?status=new&months=12", {
      scroll: false,
    });
  });

  it("writes the search to the address after a pause in typing", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderList();

    await userEvent.type(screen.getByRole("searchbox", { name: "Search orders" }), "ada");
    expect(router.replace).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(router.replace).toHaveBeenCalledWith("/admin/orders?q=ada", { scroll: false });
  });

  it("offers a link that opens a typed whole order number, for any month", () => {
    renderList({ search: "pl-009999" });
    expect(screen.getByRole("link", { name: "Open order PL-009999" })).toHaveAttribute(
      "href",
      "/admin/orders/PL-009999",
    );
  });

  it("explains an empty period and offers no filters to clear", () => {
    renderList({}, []);
    expect(screen.getByText("No orders yet")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Clear filters" })).toBeNull();
  });

  it("says nothing matches and clears the filters but keeps the period", () => {
    renderList({ status: "cancelled", months: 6 });
    expect(screen.getByText("No orders match")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/admin/orders?months=6",
    );
  });
});
