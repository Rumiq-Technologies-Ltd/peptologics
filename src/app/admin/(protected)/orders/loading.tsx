import { AdminPage } from "@/features/admin/components/AdminPage";
import { Skeleton } from "@/components/ui/skeleton";

export default function OrdersLoading() {
  return (
    <AdminPage width="list" aria-busy="true" aria-label="Loading orders">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="mt-6 h-10 w-full max-w-xl" />
      <Skeleton className="mt-4 h-10 w-full max-w-2xl" />
      <div className="mt-6 space-y-2">
        {[0, 1, 2, 3, 4].map((index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    </AdminPage>
  );
}
