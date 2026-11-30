import { Skeleton } from "@/components/ui/skeleton";

export default function ProductLabReportsLoading() {
  return (
    <div className="mx-auto max-w-6xl" aria-busy="true" aria-label="Loading product lab reports">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-6 h-12 w-full" />
      <div className="mt-6 space-y-2">
        {[0, 1, 2, 3, 4].map((index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    </div>
  );
}
