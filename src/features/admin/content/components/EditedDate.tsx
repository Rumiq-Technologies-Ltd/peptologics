"use client";

import { useSyncExternalStore } from "react";

import { formatLocalTime, formatUtcTime } from "@/features/admin/orders/components/LocalTime";

const noopSubscribe = (): (() => void) => () => undefined;

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const DAY_MONTH_UTC = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/**
 * "Edited 2 Dec" in the viewer's own time zone, with the exact time on hover. Like `LocalTime`,
 * the server and the first client render show UTC, so there is no hydration mismatch.
 */
export function EditedDate({ value }: { value: string }) {
  const inBrowser = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const date = new Date(value);

  return (
    <time dateTime={value} title={inBrowser ? formatLocalTime(value) : formatUtcTime(value)}>
      Edited {(inBrowser ? DAY_MONTH : DAY_MONTH_UTC).format(date)}
    </time>
  );
}
