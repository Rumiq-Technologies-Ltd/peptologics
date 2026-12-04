import {
  AdminSkeleton,
  SkeletonPageHeader,
  SettingsLoading,
} from "@/features/admin/components/AdminSkeleton";

/** Settings › Inquiries: the status line, the switch, the message and the end time. */
export default function SettingsInquiriesLoading() {
  return (
    <SettingsLoading label="Loading inquiries settings">
      <SkeletonPageHeader />
      <div className="border-ink-200 space-y-5 rounded-xl border bg-white p-5">
        <AdminSkeleton tone="card" className="h-5 w-40" />
        <AdminSkeleton tone="card" className="h-12 w-full" />
        <AdminSkeleton tone="card" className="h-6 w-44" />
        <AdminSkeleton tone="card" className="h-20 w-full" />
        <AdminSkeleton tone="card" className="h-9 w-full" />
      </div>
    </SettingsLoading>
  );
}
