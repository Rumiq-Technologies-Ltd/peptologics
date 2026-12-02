import Link from "next/link";

import { LocalTime } from "@/features/admin/orders/components/LocalTime";

import type { ActivityEntry } from "../types";

/** The entries of one page. A Server Component: nothing here needs the browser except the time. */
export function ActivityList({ entries }: { entries: ActivityEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="text-ink-700 text-sm">
        Nothing recorded for this month and filter. Try another month or clear the filters.
      </p>
    );
  }

  return (
    <div className="border-ink-200 overflow-x-auto rounded-lg border bg-white">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Admin activity, newest first</caption>
        <thead className="bg-ink-50 text-ink-700">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              When
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Who
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Area
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              What
            </th>
          </tr>
        </thead>
        <tbody className="divide-ink-200 divide-y">
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td className="px-4 py-3 whitespace-nowrap">
                <LocalTime value={entry.timestamp} />
              </td>
              <td className="px-4 py-3 break-all">{entry.actorEmail}</td>
              <td className="px-4 py-3">{entry.areaLabel}</td>
              <td className="px-4 py-3">
                {entry.actionLabel}
                {entry.subject ? (
                  <>
                    {" "}
                    {entry.href ? (
                      <Link
                        href={entry.href}
                        className="text-primary font-medium break-all underline underline-offset-4"
                      >
                        {entry.subject}
                      </Link>
                    ) : (
                      <span className="text-ink-950 font-medium break-all">{entry.subject}</span>
                    )}
                  </>
                ) : null}
                {entry.detail ? <span className="text-ink-600"> ({entry.detail})</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
