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
});
