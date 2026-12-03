import { Skeleton } from "@/components/ui/skeleton";
import { AdminPage } from "@/features/admin/components/AdminPage";

export default function ContentLoading() {
  return (
    <AdminPage width="form" aria-busy="true" aria-label="Loading content">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-2 h-4 w-64" />
      <Skeleton className="mt-8 h-6 w-36" />
      <div className="border-ink-200 mt-3 space-y-px overflow-hidden rounded-xl border bg-white">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-14 w-full rounded-none" />
        ))}
      </div>
    </AdminPage>
  );
}
