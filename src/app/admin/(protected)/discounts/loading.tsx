import { AdminPage } from "@/features/admin/components/AdminPage";
import { Skeleton } from "@/components/ui/skeleton";

export default function DiscountsLoading() {
  return (
    <AdminPage width="list" aria-busy="true" aria-label="Loading discounts">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-6 h-6 w-64" />
      <div className="mt-4 space-y-2">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-16 w-full" />
        ))}
      </div>
    </AdminPage>
  );
}
