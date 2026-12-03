import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ActivityEntry } from "../types";

import { ActivityList, ActivitySentence } from "./ActivityList";

function entry(over: Partial<ActivityEntry> = {}): ActivityEntry {
  return {
    id: "e1",
    timestamp: "2026-12-03T09:00:00.000Z",
    actorEmail: "owner@example.com",
    actorRole: "owner",
    action: "order_status_changed",
    areaLabel: "Orders",
    actionLabel: "Changed order",
    subject: "PL-001032",
    detail: null,
    changes: [{ label: "status", from: "New", to: "Contacted" }],
    href: "/admin/orders/PL-001032",
    ...over,
  };
}

const NOW = "2026-12-03T12:00:00.000Z";

describe("ActivityList", () => {
  it("writes each line as a sentence, with the person, their role, the area and a link", () => {
    render(<ActivityList entries={[entry()]} now={NOW} />);

    const row = screen.getByRole("row", { name: /PL-001032/ });
    expect(within(row).getByText("owner@example.com")).toBeInTheDocument();
    expect(within(row).getByText("Owner")).toBeInTheDocument();
    expect(within(row).getByText("Orders")).toBeInTheDocument();
    expect(row).toHaveTextContent("Changed order PL-001032: status from New to Contacted");
    expect(
      within(row).getByRole("link", { name: /^Open: Changed order PL-001032/ }),
    ).toHaveAttribute("href", "/admin/orders/PL-001032");
  });

  it("groups the lines by day under a heading, newest first", () => {
    render(
      <ActivityList
        entries={[
          entry({ id: "a", timestamp: "2026-12-03T09:00:00.000Z" }),
          entry({ id: "b", timestamp: "2026-12-02T09:00:00.000Z", subject: "PL-001000" }),
          entry({ id: "c", timestamp: "2026-11-30T09:00:00.000Z", subject: "PL-000999" }),
        ]}
        now={NOW}
      />,
    );

    const headings = screen
      .getAllByRole("row")
      .map((row) => row.textContent ?? "")
      .filter((text) => /^(Today|Yesterday|[A-Z][a-z]{2} \d)/.test(text));
    expect(headings).toEqual(["Today", "Yesterday", "Mon 30 Nov 2026"]);
  });

  it("shows the time as relative text with the exact time on hover", () => {
    render(<ActivityList entries={[entry()]} now={NOW} />);

    const time = screen.getByText(/UTC|ago|just now|yesterday|Dec/, { selector: "time" });
    expect(time).toHaveAttribute("datetime", "2026-12-03T09:00:00.000Z");
    expect(time.getAttribute("title")).toBeTruthy();
  });

  it("has no link column entry when there is no page, and an empty state when nothing was recorded", () => {
    const { unmount } = render(
      <ActivityList
        entries={[entry({ id: "n", href: null, subject: null, changes: [] })]}
        now={NOW}
      />,
    );
    expect(screen.queryByRole("link", { name: /^Open/ })).not.toBeInTheDocument();
    unmount();

    render(<ActivityList entries={[]} now={NOW} />);
    expect(screen.getByText("Nothing recorded")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/admin/activity",
    );
  });
});

describe("ActivitySentence", () => {
  it("adds the fact-only changes without values, and the detail in brackets", () => {
    const { container } = render(
      <ActivitySentence
        entry={entry({
          actionLabel: "Edited",
          subject: "Home › Top of the page",
          detail: "version 5",
          changes: [{ label: "photo", from: null, to: null }],
        })}
      />,
    );
    expect(container).toHaveTextContent("Edited Home › Top of the page: photo (version 5)");
  });
});
