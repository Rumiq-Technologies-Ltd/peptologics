import {
  AdminLoading,
  SkeletonFilterBar,
  SkeletonPageHeader,
  SkeletonTable,
  SkeletonTabs,
} from "@/features/admin/components/AdminSkeleton";

/** Products list: header with Add product, status tabs, filters and the table. */
export default function ProductsLoading() {
  return (
    <AdminLoading width="list" label="Loading products">
      <SkeletonPageHeader actions />
      <SkeletonTabs count={4} />
      <SkeletonFilterBar selects={2} />
      <SkeletonTable rows={8} columns={6} />
    </AdminLoading>
  );
}
