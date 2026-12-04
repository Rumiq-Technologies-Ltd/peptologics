"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/utils/cn";

import { usePendingNavigation } from "@/features/admin/components/AdminNavigationProvider";

import { SETTINGS_NAV, isSettingsItemActive } from "../constants/settingsNav";

/**
 * The Settings sub-menu: a column on the left from `lg`, a row of tabs below it. One list of
 * links, laid out two ways, so the pages are reached the same way on every screen.
 */
export function SettingsNav() {
  const pathname = usePathname();
  const { pendingHref } = usePendingNavigation();
  // The look follows the click at once; `aria-current` stays on the page that is really open.
  const selectedPath = pendingHref ? pendingHref.split("?")[0] : pathname;

  return (
    <nav
      aria-label="Settings sections"
      className="border-ink-200 -mx-1 overflow-x-auto border-b lg:mx-0 lg:w-52 lg:shrink-0 lg:overflow-visible lg:border-b-0"
    >
      <ul className="flex gap-1 px-1 lg:flex-col lg:px-0">
        {SETTINGS_NAV.map((item) => {
          const current = isSettingsItemActive(item, pathname);
          const active = isSettingsItemActive(item, selectedPath);
          return (
            <li key={item.id} className="lg:w-full">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "focus-visible:ring-ring -mb-px inline-flex h-10 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-[3px]",
                  "lg:mb-0 lg:flex lg:w-full lg:rounded-md lg:border-b-0",
                  active
                    ? "border-brand-800 text-brand-800 lg:bg-brand-50"
                    : "text-ink-600 hover:text-ink-950 lg:hover:bg-ink-50 border-transparent",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
