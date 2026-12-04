import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const path = vi.hoisted(() => ({ current: "/admin/orders/PL-001036" }));
vi.mock("next/navigation", () => ({
  usePathname: () => path.current,
  useSearchParams: () => new URLSearchParams(),
}));

import { AdminShell } from "./AdminShell";

describe("AdminShell", () => {
  it("shows the section name from the path in the top bar, and View site in a new tab", () => {
    render(
      <AdminShell email="owner@example.com" role="owner">
        <p>Page body</p>
      </AdminShell>,
    );

    const topBar = screen.getByRole("banner");
    expect(topBar).toHaveTextContent("Orders");
    const viewSite = screen.getByRole("link", { name: /View site/ });
    expect(viewSite).toHaveAttribute("target", "_blank");
    expect(viewSite).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByRole("main")).toHaveTextContent("Page body");
  });

  it("no longer shows the email, a role pill or a permanent Sign out in the bar", () => {
    render(
      <AdminShell email="owner@example.com" role="owner">
        <p>x</p>
      </AdminShell>,
    );
    expect(screen.queryByText("owner@example.com")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign out" })).not.toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("opens the drawer from the menu button and closes it with Escape", async () => {
    const user = userEvent.setup();
    render(
      <AdminShell email="editor@example.com" role="editor">
        <p>x</p>
      </AdminShell>,
    );

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Orders");
    expect(dialog).not.toHaveTextContent("Administration");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("traps focus inside the open drawer and gives it back to the menu button on close", async () => {
    const user = userEvent.setup();
    render(
      <AdminShell email="editor@example.com" role="editor">
        <button type="button">Outside</button>
      </AdminShell>,
    );

    const menu = screen.getByRole("button", { name: "Open menu" });
    await user.click(menu);
    const dialog = screen.getByRole("dialog");

    // Tabbing past the last link wraps inside the drawer, never to the page behind it.
    for (let step = 0; step < 15; step += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(menu).toHaveFocus();
  });

  it("has a Search button in the top bar, next to View site", () => {
    render(
      <AdminShell email="owner@example.com" role="owner">
        <p>x</p>
      </AdminShell>,
    );
    expect(
      within(screen.getByRole("banner")).getByRole("button", { name: /Search/ }),
    ).toBeInTheDocument();
  });

  it("marks only the admin top bar for the phone touch-target rule, so the public header is not touched", () => {
    render(
      <AdminShell email="owner@example.com" role="owner">
        <p>x</p>
      </AdminShell>,
    );
    expect(screen.getByRole("banner")).toHaveAttribute("data-admin-topbar");
  });

  it("keeps the top bar at the top of the screen while the page scrolls, above the page content", () => {
    render(
      <AdminShell email="owner@example.com" role="owner">
        <p>x</p>
      </AdminShell>,
    );
    const bar = screen.getByRole("banner");
    expect(bar.className).toContain("sticky");
    expect(bar.className).toContain("top-0");
    expect(bar.className).toContain("z-40");
    // White, with the existing bottom border, so content scrolls cleanly under it.
    expect(bar.className).toContain("bg-white");
    expect(bar.className).toContain("border-b");
    // Dialogs, sheets and menus (z-50) still sit above it.
    expect(bar.className).not.toMatch(/z-(50|\[)/);
  });
});
