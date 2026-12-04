import { readFileSync } from "node:fs";
import path from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AdminPage, PageEnter } from "./AdminPage";
import {
  AdminLoading,
  AdminSkeleton,
  SettingsLoading,
  SkeletonCard,
  SkeletonForm,
  SkeletonTable,
} from "./AdminSkeleton";

const CSS = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");

describe("the admin skeleton", () => {
  it("is a shimmering block, in a lighter tone inside a white card, and hidden from screen readers", () => {
    const { container } = render(
      <>
        <AdminSkeleton />
        <AdminSkeleton tone="card" />
      </>,
    );
    const [page, card] = Array.from(container.querySelectorAll("[data-slot=admin-skeleton]"));

    expect(page.className).toContain("admin-skeleton");
    expect(page.className).not.toContain("admin-skeleton-card");
    expect(card.className).toContain("admin-skeleton-card");
    expect(page).toHaveAttribute("aria-hidden", "true");
  });

  it("does not replace the public site's Skeleton", () => {
    const publicSkeleton = readFileSync(
      path.join(process.cwd(), "src/components/ui/skeleton.tsx"),
      "utf8",
    );
    expect(publicSkeleton).toContain("bg-accent animate-pulse");
  });
});

describe("the placeholder's CSS", () => {
  it("sweeps a soft light across the block over about 1.4 seconds", () => {
    expect(CSS).toContain("@keyframes admin-shimmer");
    expect(CSS).toMatch(
      /\.admin-skeleton\s*\{[^}]*animation:\s*admin-shimmer 1\.4s linear infinite/,
    );
  });

  it("is invisible for 150ms and then fades in over 150ms, with no JavaScript timer", () => {
    expect(CSS).toMatch(
      /\.admin-loading\s*\{\s*animation:\s*admin-appear 150ms ease-out 150ms backwards/,
    );
  });

  it("makes the page's fade-in 180ms with no fill that keeps a transform", () => {
    const rule = /\.admin-page-in\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? "";
    expect(rule).toContain("admin-rise 180ms ease-out backwards");
    expect(rule).not.toMatch(/forwards|both/);
    const keyframes = /@keyframes admin-rise\s*\{([\s\S]*?)\n\}\n/.exec(CSS)?.[1] ?? "";
    expect(keyframes).toContain("translateY(4px)");
    expect(keyframes).toContain("transform: none");
  });

  it("turns every one of these animations off, or makes it static, under reduced motion", () => {
    const reduced =
      /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*)\}\s*$/.exec(CSS)?.[1] ?? "";
    expect(reduced).toMatch(/\.admin-skeleton\s*\{[^}]*animation:\s*none/);
    expect(reduced).toMatch(/\.admin-page-in\s*\{[^}]*animation:\s*none/);
    expect(reduced).toMatch(/\.admin-progress-running\s*\{[^}]*animation:\s*none/);
    expect(reduced).toMatch(/\.admin-progress-done\s*\{[^}]*animation:\s*none/);
    // The delay stays, the fade does not.
    expect(reduced).toMatch(/\.admin-loading\s*\{[^}]*admin-appear 0s linear 150ms backwards/);
  });

  it("keeps the placeholder about 1.35:1 against the page and a white card", () => {
    // Pinned to the tokens it is built from, so a change of the greys is a visible decision.
    expect(CSS).toContain("color-mix(in srgb, var(--color-ink-200) 55%, var(--color-ink-300))");
    expect(CSS).toContain("color-mix(in srgb, var(--color-ink-200) 75%, var(--color-ink-300))");
  });
});

describe("loading roots", () => {
  it("marks the page busy, fades in by itself and does not also play the page-arrival fade", () => {
    render(
      <AdminLoading width="list" label="Loading orders">
        <p>x</p>
      </AdminLoading>,
    );
    const root = screen.getByLabelText("Loading orders");
    expect(root).toHaveAttribute("aria-busy", "true");
    expect(root.className).toContain("admin-loading");
    expect(root.className).not.toContain("admin-page-in");
  });

  it("does the same for a Settings page, whose menu is part of the layout", () => {
    render(
      <SettingsLoading label="Loading settings">
        <p>x</p>
      </SettingsLoading>,
    );
    expect(screen.getByLabelText("Loading settings")).toHaveAttribute("aria-busy", "true");
  });

  it("gives a page its arrival fade, once, and a placeholder none", () => {
    const { container } = render(
      <>
        <AdminPage width="list">a</AdminPage>
        <AdminPage width="list" enter={false}>
          b
        </AdminPage>
        <PageEnter>c</PageEnter>
      </>,
    );
    const [page, placeholder, settings] = Array.from(container.children);
    expect(page.className).toContain("admin-page-in");
    expect(placeholder.className).not.toContain("admin-page-in");
    expect(settings.className).toContain("admin-page-in");
  });
});

describe("shapes", () => {
  it("draws a table as phone cards (extra columns hidden) and as columns from sm", () => {
    const { container } = render(<SkeletonTable rows={2} columns={5} />);
    expect(container.querySelectorAll("[data-slot=admin-skeleton]").length).toBeGreaterThan(10);
    expect(container.innerHTML).toContain("max-sm:hidden");
    expect(container.innerHTML).toContain("max-sm:flex-col");
  });

  it("draws a form with a side column from lg", () => {
    const { container } = render(<SkeletonForm side />);
    expect(container.firstElementChild?.className).toContain("lg:grid-cols-[minmax(0,1fr)_20rem]");
    render(<SkeletonCard />);
  });
});
