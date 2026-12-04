import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

import { LoadingMarker } from "./LoadingMarker";
import { AdminPage, type AdminPageWidth } from "./AdminPage";

/**
 * Loading placeholders for the admin. The public site's `Skeleton` is left alone: this one is
 * visible on the grey admin page and inside white cards, sweeps a soft light across the block,
 * and (through `AdminLoading`) stays invisible for its first 150ms so a fast load shows nothing.
 * The shapes are built from the same pieces as the pages they stand in for.
 */

/** One block. `tone="card"` for a block inside a white card, `"page"` straight on the grey page. */
export function AdminSkeleton({
  className,
  tone = "page",
}: {
  className?: string;
  tone?: "page" | "card";
}) {
  return (
    <div
      data-slot="admin-skeleton"
      aria-hidden="true"
      className={cn(
        "admin-skeleton rounded-md",
        tone === "card" && "admin-skeleton-card",
        className,
      )}
    />
  );
}

/**
 * The root of every loading boundary. It sits inside the layout, so the sidebar, the top bar and
 * the Settings menu stay on screen. `aria-busy` tells a screen reader the page is loading.
 */
export function AdminLoading({
  width,
  label,
  className,
  children,
}: {
  width: AdminPageWidth;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <AdminPage
      width={width}
      enter={false}
      aria-busy="true"
      aria-label={label}
      className={cn("admin-loading space-y-6", className)}
    >
      <LoadingMarker />
      {children}
    </AdminPage>
  );
}

/** The loading version of the Settings pages, whose menu is part of the layout and stays. */
export function SettingsLoading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div aria-busy="true" aria-label={label} className="admin-loading space-y-6">
      <LoadingMarker />
      {children}
    </div>
  );
}

/** Title, an optional line under it, and an optional button area on the right. */
export function SkeletonPageHeader({
  description = true,
  actions = false,
  back = false,
}: {
  description?: boolean;
  actions?: boolean;
  back?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 space-y-2">
        {back ? <AdminSkeleton className="h-4 w-28" /> : null}
        <AdminSkeleton className="h-8 w-48" />
        {description ? <AdminSkeleton className="h-4 w-72 max-w-full" /> : null}
      </div>
      {actions ? <AdminSkeleton className="h-9 w-36" /> : null}
    </div>
  );
}

/** A row of status tabs. */
export function SkeletonTabs({ count = 5 }: { count?: number }) {
  return (
    <div className="border-ink-200 flex gap-3 border-b pb-2.5">
      {Array.from({ length: count }, (_, index) => (
        <AdminSkeleton key={index} className="h-5 w-20" />
      ))}
    </div>
  );
}

/** A search box and a select or two. */
export function SkeletonFilterBar({ selects = 1 }: { selects?: number }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <AdminSkeleton className="h-9 w-full sm:w-72" />
      {Array.from({ length: selects }, (_, index) => (
        <AdminSkeleton key={index} className="h-9 w-40" />
      ))}
    </div>
  );
}

const COLUMN_WIDTHS = ["w-40", "w-24", "w-16", "w-28", "w-20", "w-24"];

/**
 * A table: a header band and rows. On a phone every row is a card with a title and two short
 * lines, like the real list; from `sm` the columns line up.
 */
export function SkeletonTable({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="border-ink-200 overflow-hidden rounded-xl border bg-white">
      <div className="bg-ink-50 border-ink-200 hidden items-center gap-6 border-b px-4 py-3 sm:flex">
        {Array.from({ length: columns }, (_, index) => (
          <AdminSkeleton
            key={index}
            tone="card"
            className={cn("h-3", COLUMN_WIDTHS[index % COLUMN_WIDTHS.length])}
          />
        ))}
      </div>
      <div className="divide-ink-200 divide-y">
        {Array.from({ length: rows }, (_, row) => (
          <div
            key={row}
            className="flex items-center gap-6 px-4 py-3.5 max-sm:flex-col max-sm:items-stretch max-sm:gap-2"
          >
            {Array.from({ length: columns }, (_, index) => (
              <AdminSkeleton
                key={index}
                tone="card"
                className={cn(
                  "h-4",
                  COLUMN_WIDTHS[index % COLUMN_WIDTHS.length],
                  index > 1 && "max-sm:hidden",
                  index === 1 && "max-sm:w-1/2",
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A white card with a title and a few lines. */
export function SkeletonCard({
  lines = 3,
  title = true,
  className,
}: {
  lines?: number;
  title?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("border-ink-200 space-y-3 rounded-xl border bg-white p-5", className)}>
      {title ? <AdminSkeleton tone="card" className="h-5 w-40" /> : null}
      {Array.from({ length: lines }, (_, index) => (
        <AdminSkeleton
          key={index}
          tone="card"
          className={cn("h-4", index === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
    </div>
  );
}

/** A row of metric cards (a figure and a label). */
export function SkeletonMetricCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="border-ink-200 space-y-3 rounded-xl border bg-white p-5">
          <AdminSkeleton tone="card" className="h-4 w-28" />
          <AdminSkeleton tone="card" className="h-8 w-16" />
          <AdminSkeleton tone="card" className="h-3 w-36" />
        </div>
      ))}
    </div>
  );
}

/** A form: titled cards of fields, and optionally a narrower column of cards beside them (lg). */
export function SkeletonForm({
  sections = 3,
  fields = 3,
  side = false,
}: {
  sections?: number;
  fields?: number;
  side?: boolean;
}) {
  const card = (key: number) => (
    <div key={key} className="border-ink-200 space-y-4 rounded-xl border bg-white p-5">
      <AdminSkeleton tone="card" className="h-5 w-44" />
      {Array.from({ length: fields }, (_, index) => (
        <div key={index} className="space-y-2">
          <AdminSkeleton tone="card" className="h-3 w-28" />
          <AdminSkeleton tone="card" className="h-9 w-full" />
        </div>
      ))}
    </div>
  );

  return (
    <div
      className={cn(
        "gap-6",
        side ? "grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start" : "space-y-6",
      )}
    >
      <div className="min-w-0 space-y-6">
        {Array.from({ length: sections }, (_, index) => card(index))}
      </div>
      {side ? (
        <div className="space-y-6">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={2} />
        </div>
      ) : null}
    </div>
  );
}
