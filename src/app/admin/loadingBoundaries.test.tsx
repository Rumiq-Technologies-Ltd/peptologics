import { readdirSync, statSync } from "node:fs";
import path from "node:path";

import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));

const ROOT = path.join(process.cwd(), "src/app/admin");
const modules = import.meta.glob("/src/app/admin/**/loading.tsx", { eager: true }) as Record<
  string,
  { default: () => React.ReactElement }
>;

function files(dir: string, name: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    return statSync(full).isDirectory() ? files(full, name) : entry === name ? [full] : [];
  });
}

/** Pages that render at once, with nothing to wait for. */
const STATIC_PAGES = ["owner-only", "ui-kit", "[...unknown]", "no-access"];

describe("every admin page has a loading placeholder", () => {
  const pageDirs = files(ROOT, "page.tsx").map((file) => path.dirname(file));

  it("gives every page that reads data a loading.tsx of its own, matching its layout", () => {
    const missing = pageDirs
      .filter((dir) => !STATIC_PAGES.some((name) => dir.endsWith(name)))
      // `settings/general` only redirects.
      .filter((dir) => !dir.endsWith(path.join("settings", "general")))
      // The Settings pages share one page address: General is `settings/` itself.
      .filter((dir) => !readdirSync(dir).includes("loading.tsx"))
      .map((dir) => path.relative(ROOT, dir));

    expect(missing).toEqual([]);
  });

  it("has 22 placeholders, each a busy, labelled, fading-in region", () => {
    const entries = Object.entries(modules);
    expect(entries).toHaveLength(22);

    for (const [file, module] of entries) {
      const { container, unmount } = render(module.default());
      const busy = container.querySelector("[aria-busy='true']");
      expect(busy, file).not.toBeNull();
      expect(busy?.getAttribute("aria-label"), file).toBeTruthy();
      expect(busy?.className, file).toContain("admin-loading");
      expect(busy?.className, file).not.toContain("admin-page-in");
      expect(container.querySelectorAll("[data-slot=admin-skeleton]").length, file).toBeGreaterThan(
        3,
      );
      unmount();
    }
  });

  it("never draws the frame itself: the sidebar, top bar and Settings menu come from the layouts", () => {
    for (const [file, module] of Object.entries(modules)) {
      const { container, unmount } = render(module.default());
      expect(container.querySelector("nav, header, aside"), file).toBeNull();
      unmount();
    }
  });

  it("puts the Settings placeholders where the Settings layout (with its menu) wraps them", () => {
    const settings = Object.keys(modules).filter((file) => file.includes("/settings/"));
    expect(settings.sort()).toEqual([
      "/src/app/admin/(protected)/settings/compliance/loading.tsx",
      "/src/app/admin/(protected)/settings/inquiries/loading.tsx",
      "/src/app/admin/(protected)/settings/loading.tsx",
      "/src/app/admin/(protected)/settings/notifications/loading.tsx",
    ]);
    expect(files(path.join(ROOT, "(protected)", "settings"), "layout.tsx")).toHaveLength(1);
  });
});
