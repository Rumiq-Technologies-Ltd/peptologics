import { describe, expect, it } from "vitest";

import { formatRelative } from "./relativeTime";

const NOW = new Date("2026-12-03T12:00:00.000Z");
const ago = (ms: number): string => new Date(NOW.getTime() - ms).toISOString();

describe("formatRelative", () => {
  it.each([
    [10_000, "just now"],
    [5 * 60_000, "5 min ago"],
    [2 * 3_600_000 + 5, "2 h ago"],
    [24 * 3_600_000, "yesterday"],
    [3 * 24 * 3_600_000, "3 days ago"],
  ])("%d ms ago is %s", (ms, text) => {
    expect(formatRelative(ago(ms), NOW)).toBe(text);
  });

  it("falls back to a short date after 30 days", () => {
    expect(formatRelative("2026-10-01T09:00:00.000Z", NOW)).toBe("1 Oct 2026");
  });
});
