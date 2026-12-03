"use client";

import { useSyncExternalStore } from "react";

import { formatRelative } from "../utils/relativeTime";
import { formatLocalTime, formatUtcTime } from "@/features/admin/orders/components/LocalTime";

const noopSubscribe = (): (() => void) => () => undefined;

/**
 * "2 h ago" with the exact time on hover. The server and first client render show the exact UTC
 * time, and the browser then switches to the relative form, so there is no hydration mismatch.
 */
export function RelativeTime({ value, className }: { value: string; className?: string }) {
  const inBrowser = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  return (
    <time
      dateTime={value}
      title={inBrowser ? formatLocalTime(value) : `${value} (UTC)`}
      className={className}
    >
      {inBrowser ? formatRelative(value, new Date()) : formatUtcTime(value)}
    </time>
  );
}
