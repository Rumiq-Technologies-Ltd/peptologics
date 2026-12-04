"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

/** The small "Unsaved changes" note next to a form's actions: it fades in and out. */
export function UnsavedMarker({
  show,
  className,
  children = "Unsaved changes",
}: {
  show: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {show ? (
        <m.span
          key="unsaved"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={cn("text-warning shrink-0 text-xs font-medium", className)}
        >
          {children}
        </m.span>
      ) : null}
    </AnimatePresence>
  );
}
