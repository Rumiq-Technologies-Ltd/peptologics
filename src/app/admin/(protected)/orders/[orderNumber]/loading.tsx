import {
  AdminLoading,
  SkeletonCard,
  SkeletonPageHeader,
} from "@/features/admin/components/AdminSkeleton";

/** One order: header with its actions, items and details on the left, notes on the right. */
export default function OrderLoading() {
  return (
    <AdminLoading width="list" label="Loading the order">
      <SkeletonPageHeader back actions />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={5} />
        </div>
        <div className="space-y-6">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={4} />
        </div>
      </div>
    </AdminLoading>
  );
}
