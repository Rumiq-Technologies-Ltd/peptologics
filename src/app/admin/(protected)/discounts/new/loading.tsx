import {
  AdminLoading,
  SkeletonForm,
  SkeletonPageHeader,
} from "@/features/admin/components/AdminSkeleton";

/** The discount form: its cards on the left and the summary beside them. */
export default function NewDiscountLoading() {
  return (
    <AdminLoading width="form" label="Loading the discount form">
      <SkeletonPageHeader back description={false} />
      <SkeletonForm sections={3} fields={2} side />
    </AdminLoading>
  );
}
