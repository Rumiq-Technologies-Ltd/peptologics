import {
  AdminLoading,
  SkeletonFilterBar,
  SkeletonPageHeader,
  SkeletonTable,
  SkeletonTabs,
} from "@/features/admin/components/AdminSkeleton";

/** Orders list: header, status tabs, filters and the table (cards on a phone). */
export default function OrdersLoading() {
  return (
    <AdminLoading width="list" label="Loading orders">
      <SkeletonPageHeader />
      <SkeletonTabs count={6} />
      <SkeletonFilterBar />
      <SkeletonTable rows={8} columns={6} />
    </AdminLoading>
  );
}
