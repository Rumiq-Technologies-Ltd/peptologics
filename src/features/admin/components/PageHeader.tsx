import Link from "next/link";
import { ChevronLeftIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

interface PageHeaderProps {
  title: string;
  /** For identifiers such as an order number: the title in the data font. */
  titleMono?: boolean;
  /** Sits right beside the title, e.g. a status badge. */
  titleSuffix?: ReactNode;
  description?: ReactNode;
  /** A link back to the parent list, shown above the title. */
  back?: { label: string; href: string };
  /** Buttons and menus, on the right from `sm`. */
  actions?: ReactNode;
  className?: string;
}

/** The one h1 of a page: title, optional description, back link and actions. */
export function PageHeader({
  title,
  titleMono = false,
  titleSuffix,
  description,
  back,
  actions,
  className,
}: PageHeaderProps) {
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
        <div className="flex flex-wrap items-center gap-3">
          <h1 className={cn("admin-page-title", titleMono && "admin-data")}>{title}</h1>
          {titleSuffix}
        </div>
        {description ? <div className="text-ink-600 mt-1 text-sm">{description}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
