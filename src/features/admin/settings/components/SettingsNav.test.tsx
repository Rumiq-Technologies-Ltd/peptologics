import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const path = vi.hoisted(() => ({ current: "/admin/settings" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

import { SettingsNav } from "./SettingsNav";

describe("SettingsNav", () => {
  it("links the four pages, each its own address, in one list", () => {
    path.current = "/admin/settings";
    render(<SettingsNav />);

    const nav = screen.getByRole("navigation", { name: "Settings sections" });
    const links = Array.from(nav.querySelectorAll("a")).map((a) => [
      a.textContent,
      a.getAttribute("href"),
    ]);
    expect(links).toEqual([
      ["General", "/admin/settings"],
      ["Notifications", "/admin/settings/notifications"],
      ["Inquiries", "/admin/settings/inquiries"],
      ["Compliance", "/admin/settings/compliance"],
    ]);
  });

  it("is a column from lg and a row of tabs below it", () => {
    render(<SettingsNav />);
    const list = screen.getByRole("list");
    expect(list.className).toContain("lg:flex-col");
    expect(list.className).toContain("flex");
    expect(screen.getByRole("navigation").className).toContain("overflow-x-auto");
  });

  it.each([
    ["/admin/settings", "General"],
    ["/admin/settings/general", "General"],
    ["/admin/settings/notifications", "Notifications"],
    ["/admin/settings/inquiries", "Inquiries"],
    ["/admin/settings/compliance/", "Compliance"],
  ])("marks the page for %s as current", (pathname, label) => {
    path.current = pathname;
    render(<SettingsNav />);

    const current = screen
      .getAllByRole("link")
      .filter((a) => a.getAttribute("aria-current") === "page");
    expect(current.map((a) => a.textContent)).toEqual([label]);
  });
});
