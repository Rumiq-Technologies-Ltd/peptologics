import { Loader2Icon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

/**
 * The text of a button that saves, sends or checks. Idle it shows `idle`; while pending it shows a
 * small spinner and `busy`. Both are always in the button, stacked in one grid cell, so the button
 * is as wide as the longer of the two and never changes width when it starts working. The layer
 * that is not showing is hidden from sight and from screen readers.
 */
export function PendingLabel({
  pending,
  idle,
  busy,
}: {
  pending: boolean;
  idle: ReactNode;
  busy: ReactNode;
}) {
  return (
    <span className="inline-grid items-center justify-items-center">
      <span
        aria-hidden={pending ? "true" : undefined}
        className={cn("col-start-1 row-start-1", pending && "invisible")}
      >
        {idle}
      </span>
      <span
        aria-hidden={pending ? undefined : "true"}
        className={cn(
          "col-start-1 row-start-1 inline-flex items-center gap-2",
          !pending && "invisible",
        )}
      >
        <Loader2Icon
          aria-hidden="true"
          className="size-4 animate-spin motion-reduce:animate-none"
        />
        {busy}
      </span>
    </span>
  );
}
