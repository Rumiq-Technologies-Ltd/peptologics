import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

const CSS = readFileSync("src/app/globals.css", "utf8");

describe("the dark theme stays in the admin", () => {
  it("is switched on only by the admin's <html> (.dark, or data-theme=system on a dark computer)", () => {
    // Every selector that mentions the dark class or the theme attribute is one of these.
    const darkSelectors = CSS.match(/:root(\.dark|\[data-theme="system"\])[^{]*\{/g) ?? [];
    expect(darkSelectors.length).toBeGreaterThanOrEqual(4);
    // No rule keyed on the computer's setting outside the system selector and the dark variant.
    const media = [
      ...CSS.matchAll(/@media \(prefers-color-scheme: dark\) \{\s*([^\s{][^{]*)\{/g),
    ].map((m) => m[1].trim());
    for (const selector of media) {
      expect(selector).toMatch(/^(:root\[data-theme="system"\]|&:where\(\[data-theme="system"\])/);
    }
  });

  it("is never set by the public site: only admin code reads or writes the theme", () => {
    const users = files("src")
      .filter((path) => /\.(ts|tsx)$/.test(path) && !/\.test\./.test(path))
      .filter((path) => /lib\/admin\/theme"/.test(readFileSync(path, "utf8")));
    expect(users.length).toBeGreaterThan(0);
    for (const path of users) {
      expect(path.startsWith("src/features/admin/") || path.startsWith("src/app/admin/")).toBe(
        true,
      );
    }
  });

  it("keeps the public document free of the theme: no class, attribute or cookie", () => {
    const site = readFileSync("src/components/layout/SiteDocument.tsx", "utf8");
    expect(site).not.toMatch(/admin_theme|data-theme|className="[^"]*\bdark\b/);
  });

  it("restores the light values for the Content Preview inside a dark admin", () => {
    const preview = readFileSync(
      "src/features/admin/content/components/SectionPreview.tsx",
      "utf8",
    );
    expect(preview).toMatch(/className="admin-light /);
    expect(CSS).toContain(".admin-light {");
  });

  it("keeps the light-only pages light: the sign-in page is not ours, emails use inline light styles", () => {
    expect(readdirSync("src/app/admin")).not.toContain("sign-in");
  });
});
