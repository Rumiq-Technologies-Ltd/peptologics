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

    // Lab reports are Owner only (D42), so an editor never sees the item.
    expect(labels.map((label) => label?.replace("Coming soon", ""))).toEqual([
      "Home",
      "Products",
      "Orders",
      "Content",
      "Discounts",
      "Customers",
    ]);
  });

  it("makes Home a current-page link and the unbuilt items disabled, non-focusable text", () => {
    render(<AdminNav role="owner" />);

    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    // Home, Products, Orders, Lab reports, Content, Activity and Staff are links; the rest wait.
    expect(screen.getAllByRole("link")).toHaveLength(7);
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
    expect(screen.getByText("Discounts").closest("[aria-disabled='true']")).not.toBeNull();
    expect(screen.getAllByText("Coming soon")).toHaveLength(3);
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
