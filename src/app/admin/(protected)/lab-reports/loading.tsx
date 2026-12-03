import { AdminPage } from "@/features/admin/components/AdminPage";
import { Skeleton } from "@/components/ui/skeleton";

export default function LabReportsLoading() {
  return (
    <AdminPage width="list" aria-busy="true" aria-label="Loading lab reports">
      <Skeleton className="h-8 w-40" />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="mt-6 h-10 w-full max-w-xs" />
      <div className="mt-6 space-y-2">
        {[0, 1, 2, 3, 4].map((index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    </AdminPage>
  );
}
