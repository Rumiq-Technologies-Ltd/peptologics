import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pending = vi.hoisted(() => ({ href: null as string | null }));
vi.mock("./AdminNavigationProvider", () => ({
  usePendingNavigation: () => ({ pendingHref: pending.href, start: () => undefined }),
}));

import { NavigationProgress, PROGRESS_DELAY_MS } from "./NavigationProgress";

function bar() {
  return screen.queryByTestId("navigation-progress");
}

beforeEach(() => {
  vi.useFakeTimers();
  pending.href = null;
});
afterEach(() => vi.useRealTimers());

describe("NavigationProgress", () => {
  it("shows nothing when nothing is loading", () => {
    render(<NavigationProgress />);
    expect(bar()).toBeNull();
  });

  it("does not show for a load that is over within 120ms, so a fast click does not flicker", async () => {
    const view = render(<NavigationProgress />);
    pending.href = "/admin/orders";
    view.rerender(<NavigationProgress />);
    await act(async () => void vi.advanceTimersByTime(PROGRESS_DELAY_MS - 20));
    expect(bar()).toBeNull();

    pending.href = null;
    view.rerender(<NavigationProgress />);
    await act(async () => void vi.advanceTimersByTime(1000));
    expect(bar()).toBeNull();
  });

  it("shows after 120ms of loading, then completes and fades away when the page is in", async () => {
    const view = render(<NavigationProgress />);
    pending.href = "/admin/orders";
    view.rerender(<NavigationProgress />);
    await act(async () => void vi.advanceTimersByTime(PROGRESS_DELAY_MS + 10));

    expect(bar()).toHaveAttribute("data-phase", "running");
    expect(bar()?.className).toContain("admin-progress-running");
    expect(bar()).toHaveAttribute("aria-hidden", "true");

    pending.href = null;
    view.rerender(<NavigationProgress />);
    await act(async () => void vi.advanceTimersByTime(10));
    expect(bar()).toHaveAttribute("data-phase", "done");
    expect(bar()?.className).toContain("admin-progress-done");

    await act(async () => void vi.advanceTimersByTime(600));
    expect(bar()).toBeNull();
  });

  it("is a 2px brand-blue line along the bottom edge of the bar", async () => {
    const view = render(<NavigationProgress />);
    pending.href = "/admin/orders";
    view.rerender(<NavigationProgress />);
    await act(async () => void vi.advanceTimersByTime(PROGRESS_DELAY_MS + 10));

    for (const cls of ["bg-brand-600", "h-0.5", "bottom-0", "inset-x-0", "absolute"]) {
      expect(bar()?.className).toContain(cls);
    }
  });
});
