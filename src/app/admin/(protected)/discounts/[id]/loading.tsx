import {
  AdminLoading,
  SkeletonForm,
  SkeletonPageHeader,
} from "@/features/admin/components/AdminSkeleton";

/** The discount form for an existing discount. */
export default function EditDiscountLoading() {
  return (
    <AdminLoading width="form" label="Loading the discount">
      <SkeletonPageHeader back description={false} />
      <SkeletonForm sections={3} fields={2} side />
    </AdminLoading>
  );
}
