import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import type { ActivityEntry } from "@/features/admin/activity/types";
import { RelativeTime } from "@/features/admin/components/RelativeTime";

/** Owner only: the caller renders this for an Owner and nothing for an Editor. */
export function RecentActivity({ entries }: { entries: ActivityEntry[] | null }) {
  return (
    <section aria-labelledby="recent-activity" className="space-y-3">
      <h2 id="recent-activity" className="admin-section-title">
        Recent activity
      </h2>
      <Card>
        <CardContent className="p-0 sm:p-0">
          {entries === null ? (
            <p className="text-ink-600 p-4 text-sm">
              The recent changes are unavailable right now.
            </p>
          ) : entries.length === 0 ? (
            <p className="text-ink-600 p-4 text-sm">Nothing has been recorded yet.</p>
          ) : (
            <ul className="divide-ink-200 divide-y text-sm">
              {entries.map((entry) => (
                <li key={entry.id} className="space-y-0.5 p-4">
                  {/* One line per entry: a long line is cut, and the full text is on hover. */}
                  <p
                    className="truncate"
                    title={[entry.actorEmail, entry.actionLabel, entry.subject]
                      .filter(Boolean)
                      .join(" · ")}
                  >
                    <span>{entry.actorEmail}</span> · {entry.actionLabel}
                    {entry.subject ? <span className="font-medium"> {entry.subject}</span> : null}
                  </p>
                  <p className="admin-hint">
                    <RelativeTime value={entry.timestamp} />
                  </p>
                </li>
              ))}
            </ul>
          )}
          <div className="border-ink-200 border-t px-4 py-3">
            <Link
              href="/admin/activity"
              className="text-brand-600 text-sm font-medium hover:underline"
            >
              Open the full activity log
            </Link>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
