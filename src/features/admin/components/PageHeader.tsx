import Link from "next/link";
import { ChevronLeftIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** A link back to the parent list, shown above the title. */
  back?: { label: string; href: string };
  /** Buttons and menus, on the right from `sm`. */
  actions?: ReactNode;
  className?: string;
}

/** The one h1 of a page: title, optional description, back link and actions. */
export function PageHeader({ title, description, back, actions, className }: PageHeaderProps) {
  return (
    <header className={cn("mb-6 flex flex-wrap items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        {back ? (
          <Link
            href={back.href}
            className="text-brand-600 mb-2 inline-flex items-center gap-1 text-sm font-medium hover:underline"
          >
            <ChevronLeftIcon aria-hidden="true" className="size-4" />
            {back.label}
          </Link>
        ) : null}
        <h1 className="admin-page-title">{title}</h1>
        {description ? <div className="text-ink-600 mt-1 text-sm">{description}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
