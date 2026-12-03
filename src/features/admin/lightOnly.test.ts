import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/** The admin is always light (D51): nothing added for the shell may use `dark:`. */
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

  it("still keeps the dark variant tied to a .dark class, never the computer's setting", () => {
    expect(readFileSync("src/app/globals.css", "utf8")).toContain(
      "@custom-variant dark (&:where(.dark, .dark *));",
    );
  });
});
