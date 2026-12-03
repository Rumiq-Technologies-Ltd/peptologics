import { expect, test } from "@playwright/test";

import { clearInquiryList, preAcceptGate } from "./helpers";

/**
 * The site has no dark theme (D51), so a computer in dark mode must not change how form
 * controls look. Each control's computed background and colour-scheme must be identical in
 * both modes, and the fields and buttons must not pick up the grey translucent dark fill.
 *
 * Set SHOTS_DIR to also save a screenshot of each page per mode.
 */

const SHOTS_DIR = process.env.SHOTS_DIR;
const CONTROLS = "input:not([type=hidden]):not([type=checkbox]), textarea, select, main button";

interface Look {
  selector: string;
  background: string;
  colorScheme: string;
}

const PAGES = [
  { name: "products", path: "/products", add: false },
  { name: "inquiry", path: "/inquiry", add: true },
  { name: "contact", path: "/contact", add: false },
];

async function readLooks(page: import("@playwright/test").Page): Promise<Look[]> {
  return page.$$eval(CONTROLS, (nodes) =>
    nodes
      .filter((n) => (n as HTMLElement).offsetParent !== null)
      .map((n, index) => {
        const style = getComputedStyle(n);
        return {
          selector: `${n.tagName.toLowerCase()}#${index}`,
          background: style.backgroundColor,
          colorScheme: style.colorScheme,
        };
      }),
  );
}

for (const { name, path, add } of PAGES) {
  test(`${path}: controls look the same in light and dark mode`, async ({ browser }) => {
    const results: Record<string, Look[]> = {};

    for (const scheme of ["light", "dark"] as const) {
      const context = await browser.newContext({ colorScheme: scheme });
      const page = await context.newPage();
      await preAcceptGate(page);
      await clearInquiryList(page);

      if (add) {
        await page.goto("/products");
        await page.getByRole("button", { name: /^Add / }).first().click();
      }
      await page.goto(path);
      await page.waitForLoadState("networkidle");

      results[scheme] = await readLooks(page);
      if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/${name}-${scheme}.png` });
      await context.close();
    }

    expect(results.light.length).toBeGreaterThan(0);
    expect(results.dark).toEqual(results.light);
    // A control must never be left with the translucent grey dark-mode fill.
    for (const look of results.dark) {
      expect(look.colorScheme).toBe("light");
    }
  });
}
