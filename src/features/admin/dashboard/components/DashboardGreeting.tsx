"use client";

import { useSyncExternalStore } from "react";

import { greetingForHour } from "../utils/greeting";

const noopSubscribe = (): (() => void) => () => undefined;

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/**
 * "Good afternoon · Thursday 3 December 2026" in the viewer's own time. The server cannot know
 * their hour or day, so it renders a plain "Welcome" and the browser fills in the rest.
 */
export function DashboardGreeting() {
  const inBrowser = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  if (!inBrowser) return <>Welcome</>;

  const now = new Date();
  return (
    <>
      {greetingForHour(now.getHours())} · {DATE_FORMAT.format(now)}
    </>
  );
}
