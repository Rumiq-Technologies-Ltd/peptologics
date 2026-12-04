import {
  AdminLoading,
  SkeletonFilterBar,
  SkeletonMetricCards,
  SkeletonPageHeader,
  SkeletonTable,
  SkeletonTabs,
} from "@/features/admin/components/AdminSkeleton";

/** Lab reports list: header, the three figures, tabs, search and the table. */
export default function LabReportsLoading() {
  return (
    <AdminLoading width="list" label="Loading lab reports">
      <SkeletonPageHeader />
      <SkeletonMetricCards count={3} />
      <SkeletonTabs count={2} />
      <SkeletonFilterBar selects={0} />
      <SkeletonTable rows={8} columns={5} />
    </AdminLoading>
  );
}
