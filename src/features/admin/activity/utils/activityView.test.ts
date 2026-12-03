import { describe, expect, it } from "vitest";

import type { ActivityEntry } from "../types";

import { buildActivityHref, formatMonthLabel, groupByDay } from "./activityView";

function entry(id: string, timestamp: string): ActivityEntry {
  return {
    id,
    timestamp,
    actorEmail: "owner@example.com",
    actorRole: "owner",
    action: "product_updated",
    areaLabel: "Products",
    actionLabel: "Changed product",
    subject: null,
    detail: null,
    changes: [],
    href: null,
  };
}

describe("formatMonthLabel", () => {
  it("writes the month in words", () => {
    expect(formatMonthLabel("2026-12")).toBe("December 2026");
    expect(formatMonthLabel("2027-01")).toBe("January 2027");
    expect(formatMonthLabel("bogus")).toBe("bogus");
  });
});

describe("buildActivityHref", () => {
  it("keeps the address short: the default month and empty filters are left out", () => {
    expect(buildActivityHref({ month: "2026-12" }, undefined, "2026-12")).toBe("/admin/activity");
    expect(
      buildActivityHref({ month: "2026-11", person: " ana ", area: "staff" }, "CUR", "2026-12"),
    ).toBe("/admin/activity?month=2026-11&person=ana&area=staff&cursor=CUR");
  });
});

describe("groupByDay", () => {
  const NOW = new Date("2026-12-03T12:00:00.000Z");

  it("groups newest-first entries by day, calling the last two days Today and Yesterday", () => {
    const days = groupByDay(
      [
        entry("a", "2026-12-03T09:00:00.000Z"),
        entry("b", "2026-12-03T08:00:00.000Z"),
        entry("c", "2026-12-02T20:00:00.000Z"),
        entry("d", "2026-12-01T10:00:00.000Z"),
      ],
      NOW,
      "UTC",
    );

    expect(days.map((day) => day.heading)).toEqual(["Today", "Yesterday", "Tue 1 Dec 2026"]);
    expect(days.map((day) => day.entries.map((e) => e.id))).toEqual([["a", "b"], ["c"], ["d"]]);
  });

  it("groups by the viewer's own day, so a late-evening entry can fall on the next local day", () => {
    const days = groupByDay([entry("a", "2026-12-02T23:30:00.000Z")], NOW, "Asia/Karachi");
    expect(days[0]?.heading).toBe("Today");
  });

  it("skips an entry with no usable time and returns nothing for no entries", () => {
    expect(groupByDay([entry("a", "")], NOW, "UTC")).toEqual([]);
    expect(groupByDay([], NOW, "UTC")).toEqual([]);
  });
});
