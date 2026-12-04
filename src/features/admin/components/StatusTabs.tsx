"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";

import { cn } from "@/utils/cn";

import { addressOf, usePendingNavigation } from "./AdminNavigationProvider";

export interface StatusTab {
  label: string;
  /** Shown after the label. Leave out when unknown. */
  count?: number;
  href: string;
  active: boolean;
}

/**
 * Filter tabs that are plain links, so the chosen filter lives in the URL. A tab looks selected
 * the moment it is clicked, before the filtered page arrives; `aria-current` stays on the tab
 * that is really open.
 */
export function StatusTabs({ tabs, label }: { tabs: readonly StatusTab[]; label: string }) {
  const { pendingHref } = usePendingNavigation();
  // Only a click on one of these tabs moves the selection; any other link leaves it alone.
  const pendingTab = pendingHref
    ? tabs.find((tab) => addressOf(tab.href, "http://admin.local") === pendingHref)
    : undefined;

  return (
    <nav aria-label={label} className="border-ink-200 mb-4 overflow-x-auto border-b">
      <ul className="flex items-center gap-1">
        {tabs.map((tab) => {
          const selected = pendingTab ? tab === pendingTab : tab.active;
          return (
            <li key={tab.label}>
              <Link
                href={tab.href}
                aria-current={tab.active ? "page" : undefined}
                className={cn(
                  "focus-visible:ring-ring -mb-px inline-flex h-10 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-[3px]",
                  selected
                    ? "border-brand-800 text-brand-800"
                    : "text-ink-600 hover:text-ink-950 border-transparent",
                )}
              >
                {tab.label}
                {tab.count !== undefined ? (
                  // A count that changes fades in, in a pill of fixed shape, so nothing jumps.
                  <AnimatePresence initial={false}>
                    <m.span
                      key={tab.count}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="bg-ink-100 text-ink-700 rounded-full px-1.5 py-0.5 text-xs tabular-nums"
                    >
                      {tab.count}
                    </m.span>
                  </AnimatePresence>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
