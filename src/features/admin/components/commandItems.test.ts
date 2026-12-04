import { describe, expect, it } from "vitest";

import { commandsFor, filterCommands } from "./commandItems";

const labels = (role: "owner" | "editor") => commandsFor(role).map((c) => c.label);

describe("commandsFor", () => {
  it("gives an Editor only what an Editor may open or start", () => {
    const editor = labels("editor");
    expect(editor).toEqual(
      expect.arrayContaining([
        "Dashboard",
        "Orders",
        "Customers",
        "Products",
        "Content",
        "Add product",
        "Edit website content",
        "View site",
      ]),
    );
    for (const ownerOnly of [
      "Lab reports",
      "Discounts",
      "Staff",
      "Activity",
      "Settings",
      "Create discount",
      "Invite staff",
      "Add lab report",
    ]) {
      expect(editor).not.toContain(ownerOnly);
    }
    expect(editor.some((label) => label.startsWith("Settings ›"))).toBe(false);
  });

  it("gives the Owner everything, including each Settings page", () => {
    const owner = labels("owner");
    expect(owner).toEqual(
      expect.arrayContaining([
        "Lab reports",
        "Discounts",
        "Staff",
        "Activity",
        "Settings",
        "Create discount",
        "Invite staff",
        "Settings › Notifications",
        "Settings › Inquiries",
        "Settings › Compliance",
      ]),
    );
  });

  it("opens the same addresses the menus do", () => {
    const byLabel = Object.fromEntries(commandsFor("owner").map((c) => [c.label, c.href]));
    expect(byLabel["Orders"]).toBe("/admin/orders");
    expect(byLabel["Settings › Compliance"]).toBe("/admin/settings/compliance");
    expect(byLabel["Add product"]).toBe("/admin/products/new");
  });
});

describe("filterCommands", () => {
  it("shows all with nothing typed, and matches the label or a keyword", () => {
    const owner = commandsFor("owner");
    expect(filterCommands(owner, "")).toHaveLength(owner.length);
    expect(filterCommands(owner, "compli").map((c) => c.label)).toEqual(["Settings › Compliance"]);
    expect(filterCommands(owner, "new").map((c) => c.label)).toEqual(
      expect.arrayContaining(["Add product", "Create discount"]),
    );
    expect(filterCommands(owner, "zzz")).toEqual([]);
  });
});
