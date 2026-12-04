"use client";

import { ExternalLinkIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import type { AdminRole } from "@/lib/admin/roles";

import { sectionTitleForPath } from "../constants/adminNav";
import { CommandMenuLauncher } from "./CommandMenuLauncher";
import { NavigationProgress } from "./NavigationProgress";
import { UserMenu } from "./UserMenu";

/**
 * The 56px top bar. The section name comes from the path and the nav data alone; the full
 * title and breadcrumb live in the page's own `PageHeader`.
 */
export function AdminTopBar({
  email,
  role,
  menuButton,
}: {
  email: string;
  role: AdminRole;
  /** The drawer trigger, shown below `lg`. */
  menuButton: ReactNode;
}) {
  const section = sectionTitleForPath(usePathname());

  return (
    <header
      data-admin-topbar
      className="border-ink-200 sticky top-0 z-40 flex h-14 shrink-0 items-center gap-3 border-b bg-white px-4 sm:px-6"
    >
      {menuButton}
      <NavigationProgress />
      <p className="text-ink-950 min-w-0 flex-1 truncate text-sm font-semibold">{section}</p>
      <CommandMenuLauncher role={role} />
      <a
        href="/"
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        View site
        <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <UserMenu email={email} role={role} />
    </header>
  );
}
