import {
  AdminLoading,
  SkeletonCard,
  SkeletonMetricCards,
  SkeletonPageHeader,
  SkeletonTable,
} from "@/features/admin/components/AdminSkeleton";

/** The dashboard: header, the attention cards, recent inquiries and the side cards. */
export default function DashboardLoading() {
  return (
    <AdminLoading width="list" label="Loading the dashboard">
      <SkeletonPageHeader />
      <SkeletonMetricCards count={3} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <SkeletonTable rows={5} columns={4} />
        <div className="space-y-6">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={4} />
        </div>
      </div>
    </AdminLoading>
  );
}
