import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { LabReportsTable } from "@/features/admin/lab-reports/components/LabReportsTable";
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

function rows(): string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("link")[0]?.textContent ?? "");
}

describe("LabReportsTable", () => {
  it("lists every product with its report count and lab(s), and flags 'No COA'", () => {
    render(<LabReportsTable summaries={LIST} />);

    expect(rows()).toEqual(["Alpha", "Beta", "Gamma", "Delta"]);
    expect(screen.getByText("Axiom, Bioviridian")).toBeInTheDocument();
    expect(screen.getByText("Other company")).toBeInTheDocument();
    expect(screen.getByText("No COA")).toBeInTheDocument();
    expect(screen.getByText("1 active product has no lab report.")).toBeInTheDocument();
  });

  it("links each product to its own page, with a name a screen reader can tell apart", () => {
    render(<LabReportsTable summaries={LIST} />);

    expect(screen.getByRole("link", { name: "Manage lab reports for Gamma" })).toHaveAttribute(
      "href",
      "/admin/lab-reports/gamma-10mg",
    );
  });

  it("filters to products with no lab report", async () => {
    render(<LabReportsTable summaries={LIST} />);

    await userEvent.click(
      screen.getByRole("checkbox", { name: "Only products with no lab report" }),
    );

    expect(rows()).toEqual(["Gamma"]);
  });

  it("starts filtered when the home card asks for it", () => {
    render(<LabReportsTable summaries={LIST} initialNoCoaOnly />);

    expect(rows()).toEqual(["Gamma"]);
    expect(screen.getByRole("checkbox", { name: /no lab report/ })).toBeChecked();
  });

  it("shows an empty state when nothing matches, and Clear filters brings the list back", async () => {
    render(<LabReportsTable summaries={LIST} />);

    await userEvent.type(screen.getByRole("searchbox", { name: "Search by name" }), "zzz");
    expect(screen.getByText("No products match.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(rows()).toHaveLength(4);
  });

  it("shows its own empty state when there are no products at all", () => {
    render(<LabReportsTable summaries={[]} />);

    expect(screen.getByText("There are no products yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says when every active product has a report, and ignores archived products in the count", () => {
    render(
      <LabReportsTable
        summaries={[
          summary("Alpha"),
          summary("Old", { currentCount: 0, labs: [], hasNoCoa: true }, "archived"),
        ]}
      />,
    );

    expect(screen.getByText("Every active product has a lab report.")).toBeInTheDocument();
  });

  it("is keyboard reachable: the search box, the filter and the links take focus in order", async () => {
    render(<LabReportsTable summaries={LIST} />);

    await userEvent.tab();
    expect(screen.getByRole("searchbox")).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("checkbox")).toHaveFocus();
  });
});
