import type { Metadata } from "next";
import Link from "next/link";

import { getActivityService } from "@/features/admin/activity/services/container.server";
import { getCoaAdmin } from "@/features/admin/lab-reports/services/container.server";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { getCustomerAdmin } from "@/features/admin/customers/services/container.server";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import { getOrderAdmin } from "@/features/admin/orders/services/container.server";
import { getProductAdmin } from "@/features/admin/products/services/container.server";
import { loadHomeSummary } from "@/features/admin/services/homeSummary.service";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { logger } from "@/lib/logger";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";

export const metadata: Metadata = { title: "Home" };

const CARD = "border-ink-200 rounded-lg border bg-white p-5";
const LINK = "text-primary mt-3 inline-block text-sm font-medium underline underline-offset-4";

/** Active products with no lab report, or null when the count is unavailable. */
async function productsWithoutCoaCount(): Promise<number | null> {
  try {
    return await getCoaAdmin().reports.countProductsWithoutCoa();
  } catch (error) {
    logger.error("admin_home_coa_count_failed", { error });
    return null;
  }
}

/** One figure, or a plain "unavailable" line when its read failed. */
function Stat({
  title,
  value,
  unit,
  href,
  linkLabel,
}: {
  title: string;
  value: number | null;
  unit: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <li className={CARD}>
      <h2 className="text-ink-950 text-base font-semibold">{title}</h2>
      {value === null ? (
        <p className="text-ink-700 mt-1 text-sm">This figure is unavailable right now.</p>
      ) : (
        <p className="mt-1">
          <span className="text-ink-950 text-3xl font-bold">{value}</span>{" "}
          <span className="text-ink-700 text-sm">{unit}</span>
        </p>
      )}
      <Link href={href} className={LINK}>
        {linkLabel}
      </Link>
    </li>
  );
}

export default async function AdminHomePage() {
  const session = await requireAdmin({ role: "editor" });
  const isOwner = session.role === "owner";

  const orders = getOrderAdmin();
  const [summary, withoutCoa] = await Promise.all([
    loadHomeSummary(
      {
        listRecentOrders: (months) => orders.listRecent(months),
        countNewInquiries: () => orders.countNew(),
        listProductStatuses: () => getProductAdmin().products.list(),
        activity: getActivityService(),
        summarizeCustomers: () => getCustomerAdmin().summarize(),
        countActiveDiscounts: async () =>
          (await getDiscountAdmin().list()).filter((discount) => discount.status === "active")
            .length,
      },
      session.role,
    ),
    // Lab reports are Owner only (D42): an Editor's page never reads them.
    isOwner ? productsWithoutCoaCount() : Promise.resolve(null),
  ]);

  return (
    <AdminPage width="list">
      <PageHeader title="Dashboard" description={`You are signed in as ${session.email}.`} />

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat
          title="New inquiries"
          value={summary.inquiriesLast7Days}
          unit="in the last 7 days"
          href="/admin/orders"
          linkLabel="View all orders"
        />
        <Stat
          title="Waiting for a reply"
          value={summary.inquiriesNew}
          unit="still marked new (last 12 months)"
          href="/admin/orders?status=new"
          linkLabel="Review new orders"
        />
        <Stat
          title="Active products"
          value={summary.activeProducts}
          unit="on the site"
          href="/admin/products"
          linkLabel="Open products"
        />
        <li className={CARD}>
          <h2 className="text-ink-950 text-base font-semibold">Customers</h2>
          {summary.customers === null ? (
            <p className="text-ink-700 mt-1 text-sm">This figure is unavailable right now.</p>
          ) : (
            <p className="mt-1">
              <span className="text-ink-950 text-3xl font-bold">{summary.customers.total}</span>{" "}
              <span className="text-ink-700 text-sm">
                {summary.customers.total === 1 ? "customer" : "customers"},{" "}
                {summary.customers.newThisMonth} new this month
              </span>
            </p>
          )}
          <Link href="/admin/customers" className={LINK}>
            Open customers
          </Link>
        </li>
        <li className={CARD}>
          <h2 className="text-ink-950 text-base font-semibold">Content</h2>
          <p className="text-ink-700 mt-1 text-sm">
            Edit the words on the home, about, contact and lab-testing pages, the shipping line and
            the footer{isOwner ? ", the legal pages and the compliance notices" : ""}.
          </p>
          <Link href="/admin/content" className={LINK}>
            Open content
          </Link>
        </li>
        {isOwner ? (
          <>
            <Stat
              title="Lab reports"
              value={withoutCoa}
              unit={
                withoutCoa === 1 ? "product without a lab report" : "products without a lab report"
              }
              href={withoutCoa ? "/admin/lab-reports?filter=none" : "/admin/lab-reports"}
              linkLabel={withoutCoa ? "Review products without a report" : "Open lab reports"}
            />
            <Stat
              title="Discounts"
              value={summary.activeDiscounts}
              unit={summary.activeDiscounts === 1 ? "active discount" : "active discounts"}
              href="/admin/discounts"
              linkLabel="Open discounts"
            />
            <li className={CARD}>
              <h2 className="text-ink-950 text-base font-semibold">Staff</h2>
              <p className="text-ink-700 mt-1 text-sm">
                Invite people, change their role, or turn them off.
              </p>
              <Link href="/admin/staff" className={LINK}>
                Open staff
              </Link>
            </li>
          </>
        ) : null}
      </ul>

      {isOwner ? (
        <section aria-labelledby="recent-changes" className="mt-10">
          <h2 id="recent-changes" className="text-ink-950 text-lg font-semibold">
            Last changes
          </h2>
          {summary.recentChanges === null ? (
            <p className="text-ink-700 mt-2 text-sm">
              The recent changes are unavailable right now.
            </p>
          ) : summary.recentChanges.length === 0 ? (
            <p className="text-ink-700 mt-2 text-sm">Nothing has been recorded yet.</p>
          ) : (
            <ul className="border-ink-200 mt-3 divide-y rounded-lg border bg-white text-sm">
              {summary.recentChanges.map((entry) => (
                <li key={entry.id} className="flex flex-wrap gap-x-3 gap-y-1 p-3">
                  <span className="text-ink-600">
                    <LocalTime value={entry.timestamp} />
                  </span>
                  <span className="break-all">{entry.actorEmail}</span>
                  <span>
                    {entry.actionLabel}
                    {entry.subject ? <span className="font-medium"> {entry.subject}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/admin/activity" className={LINK}>
            Open the full activity log
          </Link>
        </section>
      ) : null}
    </AdminPage>
  );
}
