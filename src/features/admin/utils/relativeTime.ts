const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** "just now", "5 min ago", "2 h ago", "3 days ago"; older than 30 days is a short date. Pure. */
export function formatRelative(value: string, now: Date): string {
  const then = new Date(value);
  const elapsed = now.getTime() - then.getTime();

  if (elapsed < MINUTE_MS) return "just now";
  if (elapsed < HOUR_MS) return `${Math.floor(elapsed / MINUTE_MS)} min ago`;
  if (elapsed < DAY_MS) return `${Math.floor(elapsed / HOUR_MS)} h ago`;
  if (elapsed < 30 * DAY_MS) {
    const days = Math.floor(elapsed / DAY_MS);
    return days === 1 ? "yesterday" : `${days} days ago`;
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(then);
}
