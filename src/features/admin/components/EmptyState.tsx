import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

interface EmptyStateProps {
  icon?: LucideIcon;
  /** What is missing. */
  title: string;
  /** `h1` when the state is the whole page (errors, not found); `h2` inside a page. */
  titleAs?: "h1" | "h2";
  /** Whether that is normal, and what to do. */
  description?: ReactNode;
  /** One action. */
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  titleAs: Title = "h2",
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      {Icon ? (
        <span className="bg-ink-100 text-ink-600 mb-4 flex size-11 items-center justify-center rounded-full">
          <Icon aria-hidden="true" className="size-5" />
        </span>
      ) : null}
      <Title className="admin-card-title">{title}</Title>
      {description ? <p className="text-ink-600 mt-1 max-w-md text-sm">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
