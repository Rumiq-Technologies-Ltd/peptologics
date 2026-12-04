import {
  AdminSkeleton,
  SkeletonPageHeader,
  SettingsLoading,
} from "@/features/admin/components/AdminSkeleton";

/** Settings › Notifications: the recipient list and the two steps (send a test, save). */
export default function SettingsNotificationsLoading() {
  return (
    <SettingsLoading label="Loading notifications">
      <SkeletonPageHeader />
      <div className="border-ink-200 space-y-5 rounded-xl border bg-white p-5">
        <AdminSkeleton tone="card" className="h-5 w-44" />
        <AdminSkeleton tone="card" className="h-24 w-full" />
        {[0, 1].map((step) => (
          <div key={step} className="flex gap-3">
            <AdminSkeleton tone="card" className="size-7 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <AdminSkeleton tone="card" className="h-4 w-28" />
              <AdminSkeleton tone="card" className="h-9 w-40" />
              <AdminSkeleton tone="card" className="h-3 w-3/4" />
            </div>
          </div>
        ))}
      </div>
    </SettingsLoading>
  );
}
