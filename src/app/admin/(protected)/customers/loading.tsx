import { Skeleton } from "@/components/ui/skeleton";

export default function CustomersLoading() {
  return (
    <div className="mx-auto max-w-6xl" aria-busy="true" aria-label="Loading customers">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-6 h-6 w-64" />
      <div className="mt-4 space-y-2">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-16 w-full" />
        ))}
      </div>
    </div>
  );
}
