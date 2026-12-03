import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";
import type { HomeSummary } from "@/features/admin/services/homeSummary.service";
import type { PauseState } from "@/features/settings/utils/resolveSettings";
import type { AdminRole } from "@/lib/admin/roles";

import { DashboardGreeting } from "./DashboardGreeting";
import { NeedsAttention } from "./NeedsAttention";
import { QuickActions } from "./QuickActions";
import { RecentActivity } from "./RecentActivity";
import { RecentInquiries } from "./RecentInquiries";
import { StatsRow } from "./StatsRow";

interface DashboardViewProps {
  role: AdminRole;
  summary: HomeSummary;
  /** Owner only; null when unavailable or for an Editor. */
  withoutLabReport: number | null;
  pause: PauseState;
}

/**
 * The operational dashboard: what needs attention, what just came in, shortcuts. No analytics.
 * Two columns from `lg`, one below. The data is already role-filtered by the summary service.
 */
export function DashboardView({ role, summary, withoutLabReport, pause }: DashboardViewProps) {
  return (
    <AdminPage width="list">
      <PageHeader
        title="Dashboard"
        description={<DashboardGreeting />}
        actions={
          <Link href="/admin/orders" className={buttonVariants()}>
            View orders
          </Link>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-8">
          <NeedsAttention
            role={role}
            waitingForReply={summary.inquiriesNew}
            emailProblems={summary.emailProblems}
            withoutLabReport={withoutLabReport}
            pause={pause}
          />
          <RecentInquiries orders={summary.recentOrders} />
        </div>
        <div className="space-y-8">
          <QuickActions role={role} />
          {role === "owner" ? <RecentActivity entries={summary.recentChanges} /> : null}
        </div>
      </div>

      <div className="mt-8">
        <StatsRow summary={summary} role={role} />
      </div>
    </AdminPage>
  );
}
