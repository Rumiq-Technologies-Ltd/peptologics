import {
  AdminLoading,
  SkeletonFilterBar,
  SkeletonPageHeader,
  SkeletonTable,
} from "@/features/admin/components/AdminSkeleton";

/** Customers list: header with Export, the toolbar and the table. */
export default function CustomersLoading() {
  return (
    <AdminLoading width="list" label="Loading customers">
      <SkeletonPageHeader actions />
      <SkeletonFilterBar selects={2} />
      <SkeletonTable rows={8} columns={6} />
    </AdminLoading>
  );
}
