import {
  AdminLoading,
  SkeletonPageHeader,
  SkeletonTable,
} from "@/features/admin/components/AdminSkeleton";

/** Staff: header with Invite staff and the table. */
export default function StaffLoading() {
  return (
    <AdminLoading width="list" label="Loading staff">
      <SkeletonPageHeader actions />
      <SkeletonTable rows={4} columns={5} />
    </AdminLoading>
  );
}
