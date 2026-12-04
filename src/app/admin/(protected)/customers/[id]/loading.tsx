import {
  AdminLoading,
  SkeletonCard,
  SkeletonPageHeader,
  SkeletonTable,
} from "@/features/admin/components/AdminSkeleton";

/** One customer: contact and orders on the left, totals, tags and notes on the right. */
export default function CustomerLoading() {
  return (
    <AdminLoading width="list" label="Loading the customer">
      <SkeletonPageHeader back />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <SkeletonCard lines={4} />
          <SkeletonTable rows={3} columns={4} />
        </div>
        <div className="space-y-6">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    </AdminLoading>
  );
}
