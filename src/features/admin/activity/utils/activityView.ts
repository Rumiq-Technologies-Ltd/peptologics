import type { ActivityEntry, ActivityFilters } from "../types";

/** Pure helpers for the Activity screen: month names, addresses and grouping by day. */

const MONTH_NAME = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "2026-12" → "December 2026". Anything that is not a month is returned unchanged. */
export function formatMonthLabel(month: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  return match
    ? MONTH_NAME.format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)))
    : month;
}

/** The Activity address for a set of filters. `cursor` is the page after the first. */
export function buildActivityHref(
  filters: Pick<ActivityFilters, "month" | "person" | "area">,
  cursor?: string,
  defaultMonth?: string,
): string {
  const params = new URLSearchParams();
  if (filters.month && filters.month !== defaultMonth) params.set("month", filters.month);
  if (filters.person?.trim()) params.set("person", filters.person.trim());
  if (filters.area) params.set("area", filters.area);
  if (cursor) params.set("cursor", cursor);
  const query = params.toString();
  return query ? `/admin/activity?${query}` : "/admin/activity";
}

const DAY_KEY = (timeZone: string | undefined) =>
  new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone });

const DAY_HEADING = (timeZone: string | undefined) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone,
  });

export interface ActivityDay {
  /** `yyyy-mm-dd` in the chosen time zone: stable, for keys. */
  key: string;
  /** "Today", "Yesterday" or "Wed 2 Dec 2026". */
  heading: string;
  entries: ActivityEntry[];
}

/**
 * Groups entries (already newest first) by calendar day in `timeZone` (the viewer's own when
 * undefined). The order of the entries and of the days is kept.
 */
export function groupByDay(
  entries: readonly ActivityEntry[],
  now: Date,
  timeZone?: string,
): ActivityDay[] {
  const key = DAY_KEY(timeZone);
  const heading = DAY_HEADING(timeZone);
  const today = key.format(now);
  const yesterday = key.format(new Date(now.getTime() - 24 * 60 * 60 * 1000));

  const days: ActivityDay[] = [];
  for (const entry of entries) {
    const date = new Date(entry.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    const dayKey = key.format(date);
    let day = days[days.length - 1];
    if (!day || day.key !== dayKey) {
      day = {
        key: dayKey,
        heading:
          dayKey === today
            ? "Today"
            : dayKey === yesterday
              ? "Yesterday"
              : heading.format(date).replace(",", ""),
        entries: [],
      };
      days.push(day);
    }
    day.entries.push(entry);
  }
  return days;
}
