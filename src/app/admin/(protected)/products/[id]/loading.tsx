import {
  AdminLoading,
  SkeletonForm,
  SkeletonPageHeader,
} from "@/features/admin/components/AdminSkeleton";

/** The product form for an existing product. */
export default function EditProductLoading() {
  return (
    <AdminLoading width="form" label="Loading the product">
      <SkeletonPageHeader back description={false} />
      <SkeletonForm sections={4} fields={3} side />
    </AdminLoading>
  );
}
