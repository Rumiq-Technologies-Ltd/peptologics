import { describe, expect, it } from "vitest";

import {
  DARK,
  DARK_SYSTEM,
  LIGHT,
  LIGHT_SCOPE,
  PAIRS,
  contrast,
  pairColours,
  resolve,
  toRgb,
} from "./cssTokens";

describe("admin theme tokens", () => {
  it("makes 'Dark' and 'Follow my computer (dark)' identical", () => {
    expect(DARK_SYSTEM).toEqual(DARK);
    expect(Object.keys(DARK).length).toBeGreaterThan(40);
  });

  it("restates the light values in the Preview's light scope exactly as the theme has them", () => {
    for (const [name, value] of Object.entries(LIGHT_SCOPE)) {
      if (name === "color-scheme") continue;
      const original = resolve(name, "light");
      // The scope may write a literal where the theme has a reference; compare the colours.
      expect(toRgb(value).map(Math.round), name).toEqual(toRgb(original).map(Math.round));
    }
    // And it covers every token the dark theme changes, so nothing dark leaks into the Preview.
    const missing = Object.keys(DARK).filter(
      (name) => !(name in LIGHT_SCOPE) && name !== "color-scheme",
    );
    expect(missing).toEqual([]);
  });

  it("keeps the dark theme's surface variables in step with what the light theme defines", () => {
    for (const name of Object.keys(DARK)) {
      if (name === "color-scheme") continue;
      const known =
        name in LIGHT ||
        name.startsWith("--color-amber") ||
        name.startsWith("--color-sky") ||
        name.startsWith("--color-emerald") ||
        name.startsWith("--color-red");
      expect(known, `${name} is overridden in dark but never defined in light`).toBe(true);
    }
  });

  for (const theme of ["light", "dark"] as const) {
    describe(`WCAG AA contrast, ${theme} theme`, () => {
      for (const pair of PAIRS.filter((p) => !p.themes || p.themes.includes(theme))) {
        it(`${pair.name} is at least ${pair.min}:1`, () => {
          const [fg, bg] = pairColours(pair, theme);
          expect(contrast(fg, bg)).toBeGreaterThanOrEqual(pair.min);
        });
      }
    });
  }
});
