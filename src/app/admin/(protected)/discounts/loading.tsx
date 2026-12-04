import {
  AdminLoading,
  SkeletonFilterBar,
  SkeletonPageHeader,
  SkeletonTable,
  SkeletonTabs,
} from "@/features/admin/components/AdminSkeleton";

/** Discounts list: header, status tabs, filters and the table. */
export default function DiscountsLoading() {
  return (
    <AdminLoading width="list" label="Loading discounts">
      <SkeletonPageHeader actions />
      <SkeletonTabs count={6} />
      <SkeletonFilterBar />
      <SkeletonTable rows={5} columns={5} />
    </AdminLoading>
  );
}
