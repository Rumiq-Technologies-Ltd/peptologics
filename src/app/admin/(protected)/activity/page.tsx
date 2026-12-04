import type { Metadata } from "next";
import Link from "next/link";

import { Alert } from "@/components/ui/alert";
import { ActivityList } from "@/features/admin/activity/components/ActivityList";
import { ActivityToolbar } from "@/features/admin/activity/components/ActivityToolbar";
import { getActivityService } from "@/features/admin/activity/services/container.server";
import { buildActivityHref } from "@/features/admin/activity/utils/activityView";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { recentMonths } from "@/features/admin/orders/utils/orderMonths";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Activity" };

/** How many months the picker offers, current month first. */
const MONTHS_OFFERED = 12;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Owner only (D47): who changed what, and when. Read only. */
export default async function AdminActivityPage(props: PageProps<"/admin/activity">) {
  await requireAdmin({ role: "owner" });

  const params = await props.searchParams;
  const now = new Date();
  const months = recentMonths(now, MONTHS_OFFERED);
  const requestedMonth = first(params.month);
  const month = requestedMonth && months.includes(requestedMonth) ? requestedMonth : months[0];
  const person = first(params.person)?.slice(0, 100) ?? "";
  const area = first(params.area) ?? "";
  const cursor = first(params.cursor);

  const result = await getActivityService().list(
    { month, person: person || undefined, area: area || undefined },
    cursor,
  );

  const href = (next?: string): string =>
    buildActivityHref({ month, person, area }, next, months[0]);

  return (
    <AdminPage width="list">
      <PageHeader
        title="Activity"
        description="Who changed what, and when. Newest first, one month at a time. This is a record only."
      />

      <ActivityToolbar month={month} months={months} person={person} area={area} />

      {result.success ? (
        <>
          <ActivityList entries={result.data.entries} now={now.toISOString()} />
          <div className="mt-4 flex gap-4 text-sm">
            {cursor ? (
              <Link href={href()} className="text-brand-600 font-medium hover:underline">
                Back to the newest
              </Link>
            ) : null}
            {result.data.nextCursor ? (
              <Link
                href={href(result.data.nextCursor)}
                className="text-brand-600 font-medium hover:underline"
              >
                Older entries
              </Link>
            ) : null}
          </div>
        </>
      ) : (
        <Alert tone="danger" role="alert">
          {result.message}
        </Alert>
      )}
    </AdminPage>
  );
}
