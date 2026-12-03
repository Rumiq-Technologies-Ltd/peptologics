import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { LabReportsList } from "@/features/admin/lab-reports/components/LabReportsList";
import type { CoaProductSummary } from "@/features/admin/lab-reports/types";

function summary(
  name: string,
  over: Partial<CoaProductSummary> = {},
  status = "active",
): CoaProductSummary {
  const slug = `${name.toLowerCase()}-10mg`;
  return {
    product: { id: slug, name, slug, status, strength: 10, strengthUnit: "mg" },
    currentCount: 1,
    labs: ["axiom"],
    hasOtherCompanyReport: false,
    hasNoCoa: false,
    ...over,
  };
}

const LIST = [
  summary("Alpha"),
  summary("Beta", { labs: ["axiom", "bioviridian"], currentCount: 2 }),
  summary("Gamma", { currentCount: 0, labs: [], hasNoCoa: true }),
  summary("Delta", { labs: [], hasOtherCompanyReport: true }),
];

function renderList(over: Partial<React.ComponentProps<typeof LabReportsList>> = {}) {
  return render(<LabReportsList summaries={LIST} tab="all" search="" {...over} />);
}

function rows(): string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("link")[0]?.textContent ?? "");
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe("LabReportsList", () => {
  it("lists every product with its lab(s) as text, the count, and an amber 'No COA' flag", () => {
    renderList();

    expect(rows()).toEqual(["Alpha", "Beta", "Gamma", "Delta"]);
    expect(screen.getByText("Axiom, Bioviridian")).toBeInTheDocument();
    expect(screen.getByText("Other company")).toBeInTheDocument();
    const noCoa = screen.getByText("No COA");
    expect(noCoa.closest("[data-tone]")).toHaveAttribute("data-tone", "warning");
  });

  it("has one link per row to the product's reports and no separate Manage link", () => {
    renderList();

    expect(screen.getByRole("link", { name: "Gamma" })).toHaveAttribute(
      "href",
      "/admin/lab-reports/gamma-10mg",
    );
    expect(screen.queryByRole("link", { name: /Manage/ })).toBeNull();
  });

  it("shows the summary strip, amber when something is missing, linking to the Missing COA tab", () => {
    renderList();

    const missing = screen.getByRole("link", { name: /Missing a COA/ });
    expect(missing).toHaveAttribute("href", "/admin/lab-reports?filter=none");
    expect(missing.className).toContain("border-amber-400");
    expect(missing).toHaveTextContent("1");
    expect(screen.getByText("Products with current reports").parentElement).toHaveTextContent("3");
    expect(screen.getByText("Current reports", { selector: "p" }).parentElement).toHaveTextContent(
      "4",
    );
  });

  it("is calm when nothing is missing, and ignores archived products in the figure", () => {
    renderList({
      summaries: [
        summary("Alpha"),
        summary("Old", { currentCount: 0, labs: [], hasNoCoa: true }, "archived"),
      ],
    });

    const card = screen.getByText("Missing a COA").closest("div")!;
    expect(card.className).not.toContain("amber");
    expect(screen.getByText("Every active product has a lab report")).toBeInTheDocument();
  });

  it("opens the Missing COA tab from ?filter=none", () => {
    renderList({ tab: "none" });

    expect(rows()).toEqual(["Gamma"]);
    expect(screen.getByRole("link", { name: /^Missing COA/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: /^All/ })).toHaveAttribute(
      "href",
      "/admin/lab-reports",
    );
  });

  it("mutes archived products", () => {
    renderList({ summaries: [summary("Old", {}, "archived")] });
    expect(screen.getByRole("link", { name: "Old" }).closest("tr")!.className).toContain("ink-500");
  });

  it("writes the search to the address after a pause in typing, keeping the tab", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderList({ tab: "none" });

    await userEvent.type(screen.getByRole("searchbox"), "gam");
    expect(router.replace).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(router.replace).toHaveBeenCalledWith("/admin/lab-reports?filter=none&q=gam", {
      scroll: false,
    });
  });

  it("filters by the search in the address", () => {
    renderList({ search: "beta" });
    expect(rows()).toEqual(["Beta"]);
  });

  it("says nothing matches and offers Clear filters", () => {
    renderList({ search: "zzz" });
    expect(screen.getByText("No products match")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/admin/lab-reports",
    );
  });

  it("says every active product has a report on an empty Missing COA tab", () => {
    renderList({ summaries: [summary("Alpha")], tab: "none" });
    expect(
      screen.getByRole("heading", { name: "Every active product has a lab report" }),
    ).toBeInTheDocument();
  });

  it("has its own empty state when there are no products at all", () => {
    renderList({ summaries: [] });
    expect(screen.getByText("No products yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add product" })).toBeInTheDocument();
  });
});
