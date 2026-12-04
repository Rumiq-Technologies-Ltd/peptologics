import {
  AdminLoading,
  SkeletonFilterBar,
  SkeletonPageHeader,
  SkeletonTable,
} from "@/features/admin/components/AdminSkeleton";

/** Activity: header, the month, area and person toolbar and the table. */
export default function ActivityLoading() {
  return (
    <AdminLoading width="list" label="Loading activity">
      <SkeletonPageHeader />
      <SkeletonFilterBar selects={2} />
      <SkeletonTable rows={8} columns={5} />
    </AdminLoading>
  );
}
