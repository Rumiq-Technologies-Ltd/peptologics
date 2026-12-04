import { describe, expect, it } from "vitest";

import { ADMIN_NAV_GROUPS, isNavItemActive, sectionTitleForPath } from "./adminNav";

describe("sectionTitleForPath", () => {
  it.each([
    ["/admin", "Dashboard"],
    ["/admin/orders", "Orders"],
    ["/admin/orders/PL-001036", "Orders"],
    ["/admin/lab-reports/abc", "Lab reports"],
    ["/admin/content/home/hero", "Content"],
    ["/admin/ui-kit", "UI kit"],
    ["/admin/unknown", "Admin"],
  ])("%s is %s", (pathname, title) => {
    expect(sectionTitleForPath(pathname)).toBe(title);
  });
});

describe("isNavItemActive", () => {
  it("matches the dashboard only on /admin", () => {
    expect(isNavItemActive("/admin", "/admin")).toBe(true);
    expect(isNavItemActive("/admin", "/admin/orders")).toBe(false);
  });

  it("does not match a sibling that only shares a prefix", () => {
    expect(isNavItemActive("/admin/products", "/admin/products-old")).toBe(false);
  });
});

describe("ADMIN_NAV_GROUPS", () => {
  it("has the agreed groups in order", () => {
    expect(ADMIN_NAV_GROUPS.map((group) => group.label)).toEqual([
      null,
      "Sales",
      "Catalog",
      "Website",
      "Administration",
    ]);
  });
});
