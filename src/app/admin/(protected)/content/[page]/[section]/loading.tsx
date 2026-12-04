import {
  AdminLoading,
  AdminSkeleton,
  SkeletonCard,
  SkeletonForm,
} from "@/features/admin/components/AdminSkeleton";

/** A section editor: the header bar, a line about the version, and the fields. */
export default function SectionEditorLoading() {
  return (
    <AdminLoading width="form" label="Loading the editor">
      <div className="border-ink-200 space-y-2 rounded-xl border bg-white px-4 py-3">
        <AdminSkeleton tone="card" className="h-4 w-48" />
        <AdminSkeleton tone="card" className="h-7 w-56" />
      </div>
      <SkeletonCard lines={2} title={false} />
      <SkeletonForm sections={2} fields={3} />
    </AdminLoading>
  );
}
