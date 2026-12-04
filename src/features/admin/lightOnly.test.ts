import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * The admin's dark theme is made of tokens (globals.css), not `dark:` classes: nothing in the
 * shell, the shared components, the kit or the primitives may use `dark:`. Otherwise a class
 * written for dark would also bite wherever else the component is used.
 */
const ROOTS = ["src/features/admin/components", "src/features/admin/ui-kit", "src/components/ui"];
const NEW_PRIMITIVES = [
  "card",
  "table",
  "select",
  "dropdown-menu",
  "tabs",
  "switch",
  "radio-group",
  "tooltip",
  "alert",
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

describe("light only", () => {
  it("uses no dark: variant in the shell, shared components, kit or new primitives", () => {
    const candidates = ROOTS.flatMap(files).filter(
      (path) =>
        !path.endsWith(".test.ts") &&
        !path.endsWith(".test.tsx") &&
        (!path.startsWith("src/components/ui") ||
          NEW_PRIMITIVES.some((name) => path.endsWith(`/${name}.tsx`))),
    );
    expect(candidates.length).toBeGreaterThan(20);

    const offenders = candidates.filter((path) => /\bdark:/.test(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("ties the dark variant to the admin's own switch: the .dark class, or the computer's setting only under data-theme=system", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toContain("@custom-variant dark {");
    expect(css).toContain("&:where(.dark, .dark *)");
    expect(css).toMatch(
      /@media \(prefers-color-scheme: dark\) \{\s*&:where\(\[data-theme="system"\], \[data-theme="system"\] \*\)/,
    );
  });
});
