"use client";

import { ChevronRightIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { cn } from "@/utils/cn";

interface CollapsibleSectionProps {
  title: string;
  /** One line shown while closed (and beside the title when open): what is set here. */
  summary: string;
  /** Open on first show: the section holds a value. */
  defaultOpen: boolean;
  /** Forces it open while a field inside has a problem, so the message is never hidden. */
  hasError?: boolean;
  children: ReactNode;
}

/**
 * An optional part of a form. Closed, it shows its one-line summary; it opens by itself when it
 * already holds a value. The fields stay in the page while closed, so nothing is lost.
 */
export function CollapsibleSection({
  title,
  summary,
  defaultOpen,
  hasError = false,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const expanded = open || hasError;

  return (
    <section className="border-ink-200 rounded-xl border bg-white">
      <h2 className="m-0">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setOpen(!expanded)}
          className="hover:bg-ink-50 focus-visible:ring-ring flex w-full items-center gap-3 rounded-xl px-5 py-4 text-left focus-visible:ring-[3px] focus-visible:outline-none"
        >
          <ChevronRightIcon
            aria-hidden="true"
            className={cn(
              "text-ink-500 size-4 shrink-0 transition-transform",
              expanded && "rotate-90",
            )}
          />
          <span className="admin-card-title">{title}</span>
          <span className="text-ink-600 ml-auto truncate text-sm font-normal">{summary}</span>
        </button>
      </h2>
      <div id={bodyId} hidden={!expanded} className="border-ink-200 space-y-4 border-t p-5">
        {children}
      </div>
    </section>
  );
}
