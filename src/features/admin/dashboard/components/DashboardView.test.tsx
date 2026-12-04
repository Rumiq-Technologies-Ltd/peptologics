import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { AdminOrderSummary } from "@/features/admin/orders/types";
import type { HomeSummary } from "@/features/admin/services/homeSummary.service";

import { DashboardView } from "./DashboardView";

function order(index: number, over: Partial<AdminOrderSummary> = {}): AdminOrderSummary {
  return {
    id: `o-${index}`,
    orderNumber: `PL-00${index}`,
    createdAt: "2026-12-03T08:00:00.000Z",
    customerName: `Customer ${index}`,
    email: `c${index}@example.com`,
    itemCount: 1,
    totalCents: 14900,
    status: "new",
    deletedAt: null,
    emailProblem: false,
    ...over,
  };
}

const SUMMARY: HomeSummary = {
  inquiriesLast7Days: 6,
  inquiriesNew: 3,
  emailProblems: 0,
  recentOrders: Array.from({ length: 8 }, (_, index) => order(index + 1)),
  activeProducts: 12,
  customers: { total: 20, newThisMonth: 4 },
  activeDiscounts: 2,
  recentChanges: [
    {
      id: "a1",
      timestamp: "2026-12-03T07:00:00.000Z",
      actorEmail: "owner@example.com",
      actorRole: "owner",
      action: "product_updated",
      areaLabel: "Products",
      actionLabel: "Changed",
      subject: "Sample product",
      detail: null,
      changes: [],
      href: null,
    },
  ],
};

const NOT_PAUSED = { active: false, message: "", endsAt: null } as never;
const PAUSED = { active: true, message: "x", endsAt: null } as never;

function card(label: string): HTMLElement {
  const element = screen.getByText(label).closest("a, div");
  if (!element) throw new Error(`no card for ${label}`);
  return element as HTMLElement;
}

describe("DashboardView", () => {
  it("is titled Dashboard with a View orders action and no email line", () => {
    render(
      <DashboardView role="owner" summary={SUMMARY} withoutLabReport={0} pause={NOT_PAUSED} />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View orders" })).toHaveAttribute(
      "href",
      "/admin/orders",
    );
    expect(screen.queryByText(/signed in as/)).not.toBeInTheDocument();
  });

  it("makes a non-zero attention figure amber and a zero one calm", () => {
    render(
      <DashboardView role="owner" summary={SUMMARY} withoutLabReport={5} pause={NOT_PAUSED} />,
    );

    expect(card("Waiting for a reply").className).toContain("border-amber-400");
    expect(card("Products without a lab report").className).toContain("border-amber-400");
    expect(card("Email problems").className).not.toContain("amber");
    expect(card("Email problems")).toHaveAttribute("href", "/admin/orders?months=3");
    expect(card("Waiting for a reply")).toHaveAttribute(
      "href",
      "/admin/orders?status=new&months=12",
    );
    expect(card("Products without a lab report")).toHaveAttribute(
      "href",
      "/admin/lab-reports?filter=none",
    );
    expect(screen.getByText("orders in the last 2 months")).toBeInTheDocument();
  });

  it("lays the attention cards in one row: 3 columns, 4 while paused, above the two-column grid", () => {
    const { rerender } = render(
      <DashboardView role="owner" summary={SUMMARY} withoutLabReport={0} pause={NOT_PAUSED} />,
    );
    const grid = () => screen.getByText("Waiting for a reply").closest("a")!.parentElement!;
    expect(grid().className).toContain("lg:grid-cols-3");
    expect(grid().className).toContain("sm:grid-cols-2");

    rerender(<DashboardView role="owner" summary={SUMMARY} withoutLabReport={0} pause={PAUSED} />);
    expect(grid().className).toContain("lg:grid-cols-4");

    // The section sits before the two-column grid in the page.
    const attention = screen.getByRole("heading", { name: "Needs attention" });
    const recent = screen.getByRole("heading", { name: "Recent inquiries" });
    expect(
      attention.compareDocumentPosition(recent) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows an Owner every card, action and the activity", () => {
    render(
      <DashboardView role="owner" summary={SUMMARY} withoutLabReport={0} pause={NOT_PAUSED} />,
    );

    for (const name of [
      "Add product",
      "Add lab report",
      "Create discount",
      "Edit website content",
    ]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(screen.getByText("Products without a lab report")).toBeInTheDocument();
    expect(screen.getByText("Active discounts")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recent activity" })).toBeInTheDocument();
    expect(screen.queryByText("Staff")).not.toBeInTheDocument();
    expect(screen.queryByText(/Edit the words on the home/)).not.toBeInTheDocument();
  });

  it("hides every Owner-only figure and action from an Editor", () => {
    render(
      <DashboardView
        role="editor"
        summary={{ ...SUMMARY, activeDiscounts: null, recentChanges: null }}
        withoutLabReport={null}
        pause={NOT_PAUSED}
      />,
    );

    expect(screen.queryByText("Products without a lab report")).not.toBeInTheDocument();
    expect(screen.queryByText("Active discounts")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Recent activity" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add lab report" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Create discount" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add product" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit website content" })).toBeInTheDocument();
  });

  it("shows the paused card only while paused: a Settings link for the Owner, a notice for an Editor", () => {
    const { rerender } = render(
      <DashboardView role="owner" summary={SUMMARY} withoutLabReport={0} pause={NOT_PAUSED} />,
    );
    expect(screen.queryByText("Inquiries paused")).not.toBeInTheDocument();

    rerender(<DashboardView role="owner" summary={SUMMARY} withoutLabReport={0} pause={PAUSED} />);
    expect(card("Inquiries paused")).toHaveAttribute("href", "/admin/settings/inquiries");

    rerender(
      <DashboardView role="editor" summary={SUMMARY} withoutLabReport={null} pause={PAUSED} />,
    );
    expect(card("Inquiries paused")).not.toHaveAttribute("href");
    expect(screen.getByText(/Ask the Owner/)).toBeInTheDocument();
  });

  it("lists 8 recent orders, each row opening the order, with status and total", () => {
    render(
      <DashboardView role="owner" summary={SUMMARY} withoutLabReport={0} pause={NOT_PAUSED} />,
    );

    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(9);
    expect(within(table).getByRole("link", { name: "PL-003" })).toHaveAttribute(
      "href",
      "/admin/orders/PL-003",
    );
    expect(within(table).getAllByText("New")).toHaveLength(8);
    expect(within(table).getAllByText("$149")).toHaveLength(8);
    expect(screen.getByRole("link", { name: "View all orders" })).toHaveAttribute(
      "href",
      "/admin/orders",
    );
  });

  it("reads the recent activity as one line per entry, with the new wording and no raw ids", () => {
    render(
      <DashboardView
        role="owner"
        summary={{
          ...SUMMARY,
          recentChanges: [
            {
              ...SUMMARY.recentChanges![0]!,
              id: "a2",
              action: "coa_report_archived",
              actionLabel: "Archived lab report",
              subject: "Bioviridian COA9401 on PL3 30 mg",
              changes: [],
            },
          ],
        }}
        withoutLabReport={0}
        pause={NOT_PAUSED}
      />,
    );

    const line = screen.getByText(/Archived lab report/).closest("p")!;
    expect(line).toHaveTextContent(
      "owner@example.com · Archived lab report Bioviridian COA9401 on PL3 30 mg",
    );
    expect(line.className).toContain("truncate");
    expect(line.getAttribute("title")).toContain("Bioviridian COA9401");
  });

  it("shows an empty state when there are no inquiries", () => {
    render(
      <DashboardView
        role="owner"
        summary={{ ...SUMMARY, recentOrders: [] }}
        withoutLabReport={0}
        pause={NOT_PAUSED}
      />,
    );
    expect(screen.getByText("No inquiries yet")).toBeInTheDocument();
  });

  it("keeps the page up when figures fail: unavailable text, no amber, other cards intact", () => {
    render(
      <DashboardView
        role="owner"
        summary={{
          ...SUMMARY,
          inquiriesNew: null,
          emailProblems: null,
          recentOrders: null,
          activeProducts: null,
          customers: null,
          recentChanges: null,
        }}
        withoutLabReport={null}
        pause={NOT_PAUSED}
      />,
    );

    expect(
      screen.getAllByText("This figure is unavailable right now.").length,
    ).toBeGreaterThanOrEqual(5);
    expect(card("Waiting for a reply").className).not.toContain("amber");
    expect(screen.getByText("The recent inquiries are unavailable right now.")).toBeInTheDocument();
    expect(screen.getByText("The recent changes are unavailable right now.")).toBeInTheDocument();
    // A figure that did load is still shown.
    expect(card("Active discounts")).toHaveTextContent("2");
  });
});
