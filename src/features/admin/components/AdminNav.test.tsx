import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AdminNav } from "@/features/admin/components/AdminNav";

const path = vi.hoisted(() => ({ current: "/admin" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

function labelsOf(): string[] {
  return screen.getAllByRole("listitem").map((item) => item.textContent ?? "");
}

describe("AdminNav", () => {
  it("shows Settings to an owner and hides it from an editor", () => {
    const { rerender } = render(<AdminNav role="owner" />);
    expect(screen.getByText("Settings")).toBeInTheDocument();

    rerender(<AdminNav role="editor" />);
    expect(screen.queryByText("Settings")).not.toBeInTheDocument();
  });

  it("shows Lab reports, Staff, Activity and Discounts to an owner only", () => {
    const { rerender } = render(<AdminNav role="owner" />);
    for (const name of ["Lab reports", "Staff", "Activity", "Discounts"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }

    rerender(<AdminNav role="editor" />);
    for (const name of ["Lab reports", "Staff", "Activity", "Discounts"]) {
      expect(screen.queryByText(name)).not.toBeInTheDocument();
    }
  });

  it("lists the owner's items in the grouped order", () => {
    render(<AdminNav role="owner" />);
    expect(labelsOf()).toEqual([
      "Dashboard",
      "Orders",
      "Customers",
      "Discounts",
      "Products",
      "Lab reports",
      "Content",
      "Staff",
      "Activity",
      "Settings",
    ]);
  });

  it("shows the owner every group label", () => {
    render(<AdminNav role="owner" />);
    for (const name of ["Sales", "Catalog", "Website", "Administration"]) {
      expect(screen.getByRole("group", { name })).toBeInTheDocument();
    }
  });

  it("hides an editor's empty Administration group, label included", () => {
    render(<AdminNav role="editor" />);

    expect(screen.queryByText("Administration")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Administration" })).not.toBeInTheDocument();
    expect(labelsOf()).toEqual(["Dashboard", "Orders", "Customers", "Products", "Content"]);

    // Sales keeps its label for an editor even though Discounts is hidden inside it.
    const sales = screen.getByRole("group", { name: "Sales" });
    expect(
      within(sales)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Orders", "Customers"]);
  });

  it("marks Dashboard as the current page on /admin and only there", () => {
    path.current = "/admin";
    render(<AdminNav role="owner" />);

    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/admin");
    expect(screen.getByRole("link", { name: "Orders" })).not.toHaveAttribute("aria-current");
    expect(screen.queryByText("Coming soon")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(10);
  });

  it("marks the section of a nested path as current, with the selected fill", () => {
    path.current = "/admin/orders/PL-001036";
    render(<AdminNav role="owner" />);

    const orders = screen.getByRole("link", { name: "Orders" });
    expect(orders).toHaveAttribute("aria-current", "page");
    expect(orders.className).toContain("bg-brand-800");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
    path.current = "/admin";
  });

  it("closes the drawer through onNavigate and is reachable by keyboard", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<AdminNav role="editor" onNavigate={onNavigate} />);

    await user.tab();
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });
});
