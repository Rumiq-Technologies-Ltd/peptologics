import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
  DataTableRowActions,
  DataTableRowLink,
  DataTableSkeleton,
} from "./DataTable";

describe("DataTable", () => {
  it("pins the header at the top of the table's own scroll area, never offset over the first row", () => {
    // The table sits in an overflow-x-auto wrapper, so the header's sticky offset is measured
    // from that wrapper: any top-N other than top-0 pushes it down over the first row.
    render(
      <DataTable>
        <DataTableHeader>
          <DataTableHeadCell>Name</DataTableHeadCell>
        </DataTableHeader>
        <DataTableBody>
          <DataTableRow>
            <DataTableCell>Sample</DataTableCell>
          </DataTableRow>
        </DataTableBody>
      </DataTable>,
    );
    const header = screen.getAllByRole("rowgroup")[0]!;
    expect(header.className).toContain("sticky");
    expect(header.className).toMatch(/(^|\s)top-0(\s|$)/);
    expect(header.className).not.toMatch(/top-(?!0\b)\d/);
  });

  it("makes the main cell a real link that stretches over the row, with no JS handlers", () => {
    render(
      <DataTable>
        <DataTableHeader>
          <DataTableHeadCell>Name</DataTableHeadCell>
          <DataTableHeadCell align="right">Price</DataTableHeadCell>
        </DataTableHeader>
        <DataTableBody>
          <DataTableRow>
            <DataTableCell>
              <DataTableRowLink href="/admin/products/1">Sample</DataTableRowLink>
            </DataTableCell>
            <DataTableCell align="right" mono>
              $49.00
            </DataTableCell>
            <DataTableRowActions>
              <button type="button">Menu</button>
            </DataTableRowActions>
          </DataTableRow>
        </DataTableBody>
      </DataTable>,
    );

    const link = screen.getByRole("link", { name: "Sample" });
    expect(link).toHaveAttribute("href", "/admin/products/1");
    expect(link.className).toContain("after:absolute");
    expect(link.className).toContain("after:inset-0");
    // The row is the containing block for the stretched link.
    expect(link.closest("tr")?.className).toContain("relative");
    expect(screen.getByText("$49.00").className).toContain("text-right");
    expect(screen.getByText("$49.00").className).toContain("admin-data");
    // Interactive children sit above the stretched link.
    expect(screen.getByRole("button", { name: "Menu" }).parentElement?.className).toContain("z-10");
    expect(link.closest("tr")?.getAttribute("onclick")).toBeNull();
  });

  it("renders empty and loading slots", () => {
    const { rerender } = render(
      <table>
        <tbody>
          <DataTableEmpty columns={3} title="No products yet" description="This is normal." />
        </tbody>
      </table>,
    );
    expect(screen.getByRole("heading", { name: "No products yet" })).toBeInTheDocument();
    expect(screen.getByRole("cell")).toHaveAttribute("colspan", "3");

    rerender(
      <table>
        <tbody>
          <DataTableSkeleton columns={3} rows={2} />
        </tbody>
      </table>,
    );
    expect(document.querySelectorAll("tr")).toHaveLength(2);
  });

  it("turns each row into a stacked card on a phone: labelled values, minor columns left out, menu at the corner", () => {
    render(
      <DataTable>
        <DataTableHeader>
          <DataTableHeadCell>Product</DataTableHeadCell>
          <DataTableHeadCell>Web address</DataTableHeadCell>
          <DataTableHeadCell align="right">Price</DataTableHeadCell>
          <DataTableHeadCell>
            <span className="sr-only">Actions</span>
          </DataTableHeadCell>
        </DataTableHeader>
        <DataTableBody>
          <DataTableRow>
            <DataTableCell>
              <DataTableRowLink href="/x/1">Sample</DataTableRowLink>
            </DataTableCell>
            <DataTableCell label="Web address" hideOnPhone>
              sample-10mg
            </DataTableCell>
            <DataTableCell label="Price" align="right">
              $149
            </DataTableCell>
            <DataTableRowActions>…</DataTableRowActions>
          </DataTableRow>
        </DataTableBody>
      </DataTable>,
    );

    const table = screen.getByRole("table");
    // Below `sm` the table has no fixed width, so nothing scrolls sideways.
    expect(table.className).toContain("max-sm:block");
    expect(table.className).toContain("max-sm:min-w-0");
    expect(table.querySelector("thead")?.className).toContain("max-sm:hidden");

    const cells = screen.getAllByRole("cell");
    // The main cell has no label: it is the card's title.
    expect(cells[0]).not.toHaveAttribute("data-label");
    // A labelled cell shows its column name before the value, and a minor one is hidden.
    expect(cells[1]).toHaveAttribute("data-label", "Web address");
    expect(cells[1].className).toContain("max-sm:hidden");
    expect(cells[2]).toHaveAttribute("data-label", "Price");
    expect(cells[2].className).toContain("max-sm:before:content-[attr(data-label)]");
    expect(cells[2].className).not.toContain("max-sm:hidden");
    // The row menu sits in the card's corner.
    expect(cells[3].className).toContain("max-sm:absolute");
    expect(screen.getByRole("row", { name: /Sample/ }).className).toContain("max-sm:block");
  });
});
