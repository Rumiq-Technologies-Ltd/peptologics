import { MetricCard } from "@/features/admin/components/MetricCard";
import type { HomeSummary } from "@/features/admin/services/homeSummary.service";
import type { AdminRole } from "@/lib/admin/roles";

const UNAVAILABLE = "This figure is unavailable right now.";

function figure(value: number | null): number | string {
  return value === null ? "—" : value;
}

/** Four neutral, clickable figures. Active discounts is Owner only. */
export function StatsRow({ summary, role }: { summary: HomeSummary; role: AdminRole }) {
  const { customers } = summary;

  return (
    <section aria-labelledby="at-a-glance" className="space-y-3">
      <h2 id="at-a-glance" className="admin-section-title">
        At a glance
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="New inquiries"
          value={figure(summary.inquiriesLast7Days)}
          hint={summary.inquiriesLast7Days === null ? UNAVAILABLE : "in the last 7 days"}
          href="/admin/orders"
        />
        <MetricCard
          label="Active products"
          value={figure(summary.activeProducts)}
          hint={summary.activeProducts === null ? UNAVAILABLE : "on the site"}
          href="/admin/products"
        />
        <MetricCard
          label="Customers"
          value={customers === null ? "—" : customers.total}
          hint={customers === null ? UNAVAILABLE : `${customers.newThisMonth} new this month`}
          href="/admin/customers"
        />
        {role === "owner" ? (
          <MetricCard
            label="Active discounts"
            value={figure(summary.activeDiscounts)}
            hint={summary.activeDiscounts === null ? UNAVAILABLE : "right now"}
            href="/admin/discounts"
          />
        ) : null}
      </div>
    </section>
  );
}
