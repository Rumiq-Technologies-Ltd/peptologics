"use client";

import { useEffect } from "react";

import { usePendingNavigation } from "./AdminNavigationProvider";

/** Renders nothing; while mounted it tells the progress bar that a route skeleton is showing. */
export function LoadingMarker(): null {
  const { registerSkeleton } = usePendingNavigation();
  useEffect(() => registerSkeleton(), [registerSkeleton]);
  return null;
}
