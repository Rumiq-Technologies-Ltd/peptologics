import {
  AdminLoading,
  AdminSkeleton,
  SkeletonPageHeader,
  SkeletonTable,
} from "@/features/admin/components/AdminSkeleton";

/** Content overview: three groups of page cards, each with its section rows. */
export default function ContentLoading() {
  return (
    <AdminLoading width="form" label="Loading content">
      <SkeletonPageHeader />
      {[3, 2, 4].map((rows, index) => (
        <div key={index} className="space-y-3">
          <AdminSkeleton className="h-6 w-40" />
          <SkeletonTable rows={rows} columns={2} />
        </div>
      ))}
    </AdminLoading>
  );
}
