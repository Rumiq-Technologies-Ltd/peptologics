import { describe, expect, it } from "vitest";

import {
  ADMIN_THEME_COOKIE,
  ADMIN_THEMES,
  adminThemeCookie,
  parseAdminTheme,
  themeAttributes,
} from "./theme";

describe("admin theme", () => {
  it("offers Light, Dark and Follow my computer, and defaults to Light", () => {
    expect(ADMIN_THEMES).toEqual(["light", "dark", "system"]);
    expect(parseAdminTheme(undefined)).toBe("light");
    expect(parseAdminTheme(null)).toBe("light");
    expect(parseAdminTheme("")).toBe("light");
    expect(parseAdminTheme("purple")).toBe("light");
  });

  it("reads each of the three stored values", () => {
    expect(parseAdminTheme("light")).toBe("light");
    expect(parseAdminTheme("dark")).toBe("dark");
    expect(parseAdminTheme("system")).toBe("system");
  });

  it("writes a one-year, SameSite=Lax cookie limited to /admin, Secure over https", () => {
    const cookie = adminThemeCookie("dark", true);
    expect(cookie).toContain(`${ADMIN_THEME_COOKIE}=dark`);
    expect(cookie).toContain("Path=/admin");
    expect(cookie).toContain("Max-Age=31536000");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
    expect(adminThemeCookie("light", false)).not.toContain("Secure");
    expect(cookie).not.toMatch(/HttpOnly/i);
  });

  it("puts the dark class on <html> for Dark only; the raw choice is always the data attribute", () => {
    expect(themeAttributes("dark")).toEqual({ className: "dark", dataTheme: "dark" });
    expect(themeAttributes("light")).toEqual({ className: "", dataTheme: "light" });
    expect(themeAttributes("system")).toEqual({ className: "", dataTheme: "system" });
  });
});
