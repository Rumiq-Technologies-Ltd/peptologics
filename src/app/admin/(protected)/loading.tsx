import {
  AdminLoading,
  SkeletonCard,
  SkeletonPageHeader,
} from "@/features/admin/components/AdminSkeleton";

/** The fallback for an admin page without a placeholder of its own. */
export default function AdminLoadingPage() {
  return (
    <AdminLoading width="list" label="Loading">
      <SkeletonPageHeader />
      <SkeletonCard lines={3} />
      <SkeletonCard lines={3} />
    </AdminLoading>
  );
}
