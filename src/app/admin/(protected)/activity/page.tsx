import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ActivityList } from "@/features/admin/activity/components/ActivityList";
import { getActivityService } from "@/features/admin/activity/services/container.server";
import { ACTIVITY_AREAS } from "@/features/admin/activity/utils/areas";
import { recentMonths } from "@/features/admin/orders/utils/orderMonths";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";

export const metadata: Metadata = { title: "Activity" };

/** How many months the picker offers, current month first. */
const MONTHS_OFFERED = 12;

const FIELD_CLASS =
  "border-input bg-background h-9 rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:ring-ring outline-none";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Owner only (D47): who changed what, and when. Read only. */
export default async function AdminActivityPage(props: PageProps<"/admin/activity">) {
  await requireAdmin({ role: "owner" });

  const params = await props.searchParams;
  const months = recentMonths(new Date(), MONTHS_OFFERED);
  const requestedMonth = first(params.month);
  const month = requestedMonth && months.includes(requestedMonth) ? requestedMonth : months[0];
  const person = first(params.person)?.slice(0, 100) ?? "";
  const area = first(params.area) ?? "";
  const cursor = first(params.cursor);

  const result = await getActivityService().list(
    { month, person: person || undefined, area: area || undefined },
    cursor,
  );

  const query = (extra: Record<string, string>): string =>
    `?${new URLSearchParams({ month, ...(person ? { person } : {}), ...(area ? { area } : {}), ...extra })}`;

  return (
    <AdminPage width="list">
      <PageHeader
        title="Activity"
        description="Who changed what, and when. Newest first, one month at a time. This is a record only."
      />

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label htmlFor="activity-month" className="text-ink-800 block text-sm font-medium">
            Month
          </label>
          <select id="activity-month" name="month" defaultValue={month} className={FIELD_CLASS}>
            {months.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="activity-person" className="text-ink-800 block text-sm font-medium">
            Person (email contains)
          </label>
          <input
            id="activity-person"
            name="person"
            type="text"
            defaultValue={person}
            maxLength={100}
            className={FIELD_CLASS}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="activity-area" className="text-ink-800 block text-sm font-medium">
            Area
          </label>
          <select id="activity-area" name="area" defaultValue={area} className={FIELD_CLASS}>
            <option value="">All areas</option>
            {ACTIVITY_AREAS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit">Show</Button>
      </form>

      <div className="mt-6">
        {result.success ? (
          <>
            <ActivityList entries={result.data.entries} />
            <div className="mt-4 flex gap-4 text-sm">
              {cursor ? (
                <Link
                  href={query({})}
                  className="text-primary font-medium underline underline-offset-4"
                >
                  Back to the newest
                </Link>
              ) : null}
              {result.data.nextCursor ? (
                <Link
                  href={query({ cursor: result.data.nextCursor })}
                  className="text-primary font-medium underline underline-offset-4"
                >
                  Older entries
                </Link>
              ) : null}
            </div>
          </>
        ) : (
          <p
            role="alert"
            className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
          >
            {result.message}
          </p>
        )}
      </div>
    </AdminPage>
  );
}
