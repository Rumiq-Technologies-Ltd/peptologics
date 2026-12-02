import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AdminNav } from "@/features/admin/components/AdminNav";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));

describe("AdminNav", () => {
  it("shows Settings to an owner and hides it from an editor", () => {
    const { rerender } = render(<AdminNav role="owner" />);
    expect(screen.getByText("Settings")).toBeInTheDocument();

    rerender(<AdminNav role="editor" />);
    expect(screen.queryByText("Settings")).not.toBeInTheDocument();
  });

  it("shows Lab reports to an owner and hides it from an editor", () => {
    const { rerender } = render(<AdminNav role="owner" />);
    expect(screen.getByRole("link", { name: "Lab reports" })).toBeInTheDocument();

    rerender(<AdminNav role="editor" />);
    expect(screen.queryByText("Lab reports")).not.toBeInTheDocument();
  });

  it("shows Staff and Activity to an owner and hides them from an editor completely", () => {
    const { rerender } = render(<AdminNav role="owner" />);
    expect(screen.getByRole("link", { name: "Staff" })).toHaveAttribute("href", "/admin/staff");
    expect(screen.getByRole("link", { name: "Activity" })).toHaveAttribute(
      "href",
      "/admin/activity",
    );

    rerender(<AdminNav role="editor" />);
    expect(screen.queryByText("Staff")).not.toBeInTheDocument();
    expect(screen.queryByText("Activity")).not.toBeInTheDocument();
  });

  it("lists every other item for an editor, in order", () => {
    render(<AdminNav role="editor" />);
    const labels = screen.getAllByRole("listitem").map((item) => item.textContent);

    // Lab reports (D42) and Discounts (D48) are Owner only, so an editor never sees them.
    expect(labels.map((label) => label?.replace("Coming soon", ""))).toEqual([
      "Home",
      "Products",
      "Orders",
      "Content",
      "Customers",
    ]);
  });

  it("makes Home a current-page link and every built item a link", () => {
    render(<AdminNav role="owner" />);

    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    // Home, Products, Orders, Lab reports, Content, Activity, Staff, Discounts, Customers and Settings.
    expect(screen.getAllByRole("link")).toHaveLength(10);
    expect(screen.getByRole("link", { name: "Products" })).toHaveAttribute(
      "href",
      "/admin/products",
    );
    expect(screen.getByRole("link", { name: "Orders" })).toHaveAttribute("href", "/admin/orders");
    expect(screen.getByRole("link", { name: "Lab reports" })).toHaveAttribute(
      "href",
      "/admin/lab-reports",
    );
    expect(screen.getByRole("link", { name: "Content" })).toHaveAttribute("href", "/admin/content");
    expect(screen.getByRole("link", { name: "Discounts" })).toHaveAttribute(
      "href",
      "/admin/discounts",
    );
    expect(screen.getByRole("link", { name: "Customers" })).toHaveAttribute(
      "href",
      "/admin/customers",
    );
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/admin/settings",
    );
    expect(screen.queryByText("Coming soon")).not.toBeInTheDocument();
  });

  it("closes the drawer through onNavigate and is reachable by keyboard", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<AdminNav role="editor" onNavigate={onNavigate} />);

    await user.tab();
    expect(screen.getByRole("link", { name: "Home" })).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });
});
