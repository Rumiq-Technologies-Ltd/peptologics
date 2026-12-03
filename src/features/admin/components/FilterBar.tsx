import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

/** The toolbar above a list: search, selects and toggles in one wrapping row. */
export function FilterBar({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div role="search" className={cn("mb-4 flex flex-wrap items-center gap-3", className)}>
      {children}
    </div>
  );
}
