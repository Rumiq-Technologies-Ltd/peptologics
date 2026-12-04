import {
  AdminLoading,
  SkeletonForm,
  SkeletonPageHeader,
} from "@/features/admin/components/AdminSkeleton";

/** The product form. */
export default function NewProductLoading() {
  return (
    <AdminLoading width="form" label="Loading the product form">
      <SkeletonPageHeader back description={false} />
      <SkeletonForm sections={4} fields={3} side />
    </AdminLoading>
  );
}
