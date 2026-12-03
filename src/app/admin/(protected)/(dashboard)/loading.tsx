import { Skeleton } from "@/components/ui/skeleton";
import { AdminPage } from "@/features/admin/components/AdminPage";

/** The dashboard's shape: header, two columns from `lg`, with the figures under the list. */
export default function DashboardLoading() {
  return (
    <AdminPage width="list" aria-busy="true" aria-label="Loading dashboard">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-3 mb-6 h-5 w-64 max-w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-8">
          <Skeleton className="h-72 rounded-xl" />
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-24 rounded-xl" />
            ))}
          </div>
        </div>
        <div className="space-y-8">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    </AdminPage>
  );
}
