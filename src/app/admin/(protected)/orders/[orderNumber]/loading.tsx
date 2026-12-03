import { AdminPage } from "@/features/admin/components/AdminPage";
import { Skeleton } from "@/components/ui/skeleton";

export default function OrderLoading() {
  return (
    <AdminPage width="list" aria-busy="true" aria-label="Loading order">
      <Skeleton className="h-6 w-24" />
      <Skeleton className="mt-4 h-8 w-48" />
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Skeleton className="h-64" />
          <Skeleton className="h-48" />
        </div>
        <div className="space-y-6">
          <Skeleton className="h-32" />
          <Skeleton className="h-56" />
        </div>
      </div>
    </AdminPage>
  );
}
