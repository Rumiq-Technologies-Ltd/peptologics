import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ path: "/admin/orders", pending: null as string | null }));
vi.mock("next/navigation", () => ({ usePathname: () => state.path }));
vi.mock("./AdminNavigationProvider", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePendingNavigation: () => ({ pendingHref: state.pending, start: () => undefined }),
}));

import { SettingsNav } from "@/features/admin/settings/components/SettingsNav";

import { AdminNav } from "./AdminNav";
import { StatusTabs } from "./StatusTabs";

beforeEach(() => {
  state.path = "/admin/orders";
  state.pending = null;
});

const isSelected = (link: HTMLElement) => /bg-brand-800/.test(link.className);

describe("the sidebar answers a click at once", () => {
  it("shows the clicked item as selected and the old one as not, while the page loads", () => {
    state.pending = "/admin/customers";
    render(<AdminNav role="owner" />);

    expect(isSelected(screen.getByRole("link", { name: "Customers" }))).toBe(true);
    expect(isSelected(screen.getByRole("link", { name: "Orders" }))).toBe(false);
  });

  it("keeps aria-current on the page that is really open until the new one arrives", () => {
    state.pending = "/admin/customers";
    render(<AdminNav role="owner" />);

    expect(screen.getByRole("link", { name: "Orders" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Customers" })).not.toHaveAttribute("aria-current");
  });

  it("falls back to the real page when nothing is pending (a failed or finished navigation)", () => {
    render(<AdminNav role="owner" />);

    expect(isSelected(screen.getByRole("link", { name: "Orders" }))).toBe(true);
    expect(isSelected(screen.getByRole("link", { name: "Customers" }))).toBe(false);
  });

  it("selects the section for a deeper address, such as an order page", () => {
    state.pending = "/admin/orders/PL-001032?x=1";
    state.path = "/admin/customers";
    render(<AdminNav role="owner" />);

    expect(isSelected(screen.getByRole("link", { name: "Orders" }))).toBe(true);
  });
});

describe("the Settings menu answers a click at once", () => {
  it("moves the selected look to the clicked page, with aria-current staying on the open one", () => {
    state.path = "/admin/settings";
    state.pending = "/admin/settings/notifications";
    render(<SettingsNav />);

    const general = screen.getByRole("link", { name: "General" });
    const notifications = screen.getByRole("link", { name: "Notifications" });
    expect(notifications.className).toContain("text-brand-800");
    expect(general.className).not.toContain("text-brand-800");
    expect(general).toHaveAttribute("aria-current", "page");
    expect(notifications).not.toHaveAttribute("aria-current");
  });
});

describe("the status tabs answer a click at once", () => {
  const tabs = [
    { label: "All", count: 4, href: "/admin/orders", active: true },
    { label: "New", count: 1, href: "/admin/orders?status=new", active: false },
    { label: "Completed", count: 1, href: "/admin/orders?status=completed", active: false },
  ];

  it("selects the clicked tab, even though only the query changes", () => {
    state.pending = "/admin/orders?status=new";
    render(<StatusTabs tabs={tabs} label="Order status" />);

    expect(screen.getByRole("link", { name: /^New/ }).className).toContain("border-brand-800");
    expect(screen.getByRole("link", { name: /^All/ }).className).not.toContain("border-brand-800");
    expect(screen.getByRole("link", { name: /^All/ })).toHaveAttribute("aria-current", "page");
  });

  it("leaves the selection alone when the pending click was some other link, such as a row", () => {
    state.pending = "/admin/orders/PL-001032";
    render(<StatusTabs tabs={tabs} label="Order status" />);

    expect(screen.getByRole("link", { name: /^All/ }).className).toContain("border-brand-800");
    expect(screen.getByRole("link", { name: /^New/ }).className).not.toContain("border-brand-800");
  });
});
