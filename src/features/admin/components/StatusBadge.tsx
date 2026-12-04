"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";

import {
  STATUS_DISPLAY,
  TONE_CLASSES,
  type StatusDisplay,
  type StatusDomain,
} from "../constants/statusTone";
import { cn } from "@/utils/cn";

type StatusBadgeProps = {
  [D in StatusDomain]: { domain: D; status: keyof (typeof STATUS_DISPLAY)[D] };
}[StatusDomain] & { className?: string };

/** A status as a dot plus its name, so meaning never rests on colour alone. */
export function StatusBadge({ domain, status, className }: StatusBadgeProps) {
  const display = (STATUS_DISPLAY[domain] as Record<string, StatusDisplay>)[status as string];
  const classes = TONE_CLASSES[display.tone];

  // A changed status cross-fades: the old badge fades out, then the new one fades in. A badge
  // present at first paint does not animate.
  return (
    <AnimatePresence initial={false} mode="wait">
      <m.span
        key={`${domain}:${String(status)}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        data-tone={display.tone}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-transparent px-2.5 py-1 text-xs leading-none font-medium whitespace-nowrap",
          classes.pill,
          className,
        )}
      >
        <span aria-hidden="true" className={cn("size-1.5 rounded-full", classes.dot)} />
        {display.label}
      </m.span>
    </AnimatePresence>
  );
}
