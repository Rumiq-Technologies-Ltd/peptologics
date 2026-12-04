import {
  AdminLoading,
  SkeletonCard,
  SkeletonPageHeader,
} from "@/features/admin/components/AdminSkeleton";

/** One product's lab reports: header with Add report and the report cards. */
export default function ProductReportsLoading() {
  return (
    <AdminLoading width="form" label="Loading the lab reports">
      <SkeletonPageHeader back actions />
      <SkeletonCard lines={4} />
      <SkeletonCard lines={4} />
    </AdminLoading>
  );
}
