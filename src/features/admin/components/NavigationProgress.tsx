"use client";

import { useEffect, useState } from "react";

import { usePendingNavigation } from "./AdminNavigationProvider";

/** A load must take this long before the bar shows, so a fast click does not flicker. */
export const PROGRESS_DELAY_MS = 120;
const FINISH_MS = 400;

type Phase = "idle" | "running" | "done";

/**
 * The slim bar along the bottom edge of the admin top bar. It starts only if a navigation is
 * still loading after 120ms (a pending click, or a route skeleton on screen), creeps forward, and completes and fades when the page is in. It is
 * decoration: screen readers get the page's own `aria-busy` placeholder.
 */
export function NavigationProgress() {
  const { pendingHref, skeletonMounted } = usePendingNavigation();
  const loading = Boolean(pendingHref) || skeletonMounted;
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    if (loading) {
      const show = setTimeout(() => setPhase("running"), PROGRESS_DELAY_MS);
      return () => clearTimeout(show);
    }
    // Done: finish the bar if it was showing, and show nothing if the page came back fast.
    const finish = setTimeout(() => setPhase((now) => (now === "running" ? "done" : "idle")), 0);
    return () => clearTimeout(finish);
  }, [loading]);

  useEffect(() => {
    if (phase !== "done") return;
    const hide = setTimeout(() => setPhase("idle"), FINISH_MS);
    return () => clearTimeout(hide);
  }, [phase]);

  if (phase === "idle") return null;

  return (
    <div
      aria-hidden="true"
      data-testid="navigation-progress"
      data-phase={phase}
      className={`admin-progress bg-brand-600 pointer-events-none absolute inset-x-0 bottom-0 h-0.5 ${
        phase === "running" ? "admin-progress-running" : "admin-progress-done"
      }`}
    />
  );
}
