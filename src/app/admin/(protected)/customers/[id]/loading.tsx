import { Skeleton } from "@/components/ui/skeleton";

export default function CustomerLoading() {
  return (
    <div className="mx-auto max-w-6xl" aria-busy="true" aria-label="Loading customer">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="mt-4 h-8 w-64" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}
