import Link from "next/link";

import { cn } from "@/utils/cn";

export interface StatusTab {
  label: string;
  /** Shown after the label. Leave out when unknown. */
  count?: number;
  href: string;
  active: boolean;
}

/**
 * Filter tabs that are plain links, so the chosen filter lives in the URL and the component
 * works from a server component with no handlers.
 */
export function StatusTabs({ tabs, label }: { tabs: readonly StatusTab[]; label: string }) {
  return (
    <nav aria-label={label} className="border-ink-200 mb-4 overflow-x-auto border-b">
      <ul className="flex items-center gap-1">
        {tabs.map((tab) => (
          <li key={tab.label}>
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "focus-visible:ring-ring -mb-px inline-flex h-10 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-[3px]",
                tab.active
                  ? "border-brand-800 text-brand-800"
                  : "text-ink-600 hover:text-ink-950 border-transparent",
              )}
            >
              {tab.label}
              {tab.count !== undefined ? (
                <span className="bg-ink-100 text-ink-700 rounded-full px-1.5 py-0.5 text-xs tabular-nums">
                  {tab.count}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
