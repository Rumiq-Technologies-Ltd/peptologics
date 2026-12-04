import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import type { TableBody } from "@/components/ui/table";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/utils/cn";

import { EmptyState } from "./EmptyState";
import { MotionBody, MotionRow } from "./DataTableMotion";

/**
 * Composable table pieces (D51). All server-component safe: no state, no handlers, no function
 * props. A row opens its record through a stretched link: the main cell holds a real `<Link>`
 * (`DataTableRowLink`) whose `::after` covers the whole row, so the row is clickable and
 * keyboard and screen-reader users get an ordinary link. Anything else clickable in the row
 * (the "…" menu, a second link) goes in `DataTableRowActions` or `DataTableInteractive`, which sit
 * above the stretched link with `relative z-10`.
 *
 *   <DataTable>
 *     <DataTableHeader><DataTableHeadCell>Name</DataTableHeadCell>…</DataTableHeader>
 *     <DataTableBody>
 *       <DataTableRow>
 *         <DataTableCell><DataTableRowLink href="/admin/x/1">Name</DataTableRowLink></DataTableCell>
 *         <DataTableCell align="right" mono>1,200</DataTableCell>
 *         <DataTableRowActions><RowActionsMenu … /></DataTableRowActions>
 *       </DataTableRow>
 *     </DataTableBody>
 *   </DataTable>
 */
export function DataTable({ className, ...props }: ComponentProps<typeof Table>) {
  return (
    <div className="border-ink-200 overflow-hidden rounded-xl border bg-white">
      {/* From `sm` a table; on a phone each row is a stacked card (see the cells), so nothing scrolls sideways. */}
      <Table className={cn("max-sm:block max-sm:min-w-0", className)} {...props} />
    </div>
  );
}

export function DataTableHeader({ children }: { children: ReactNode }) {
  return (
    <TableHeader className="sticky top-14 z-10 max-sm:hidden">
      <TableRow>{children}</TableRow>
    </TableHeader>
  );
}

export function DataTableHeadCell({
  align = "left",
  className,
  ...props
}: ComponentProps<typeof TableHead> & { align?: "left" | "right" }) {
  return <TableHead className={cn(align === "right" && "text-right", className)} {...props} />;
}

export function DataTableBody({ className, ...props }: ComponentProps<typeof TableBody>) {
  return <MotionBody className={cn("max-sm:block", className)} {...props} />;
}

/**
 * A row. It fades out when it leaves and in when it returns, and the rows below move smoothly
 * (`animated={false}` turns that off for a row something else moves, such as a drag-to-reorder
 * row).
 */
export function DataTableRow({
  className,
  animated = true,
  ...props
}: ComponentProps<typeof TableRow> & { animated?: boolean }) {
  const classes = cn(
    "hover:bg-ink-50 has-[a:focus-visible]:bg-ink-50",
    // A phone card: the first cell leaves room for the row's "…" menu at the top right.
    "max-sm:block max-sm:px-4 max-sm:py-3 max-sm:[&>td:first-child]:pr-10",
    className,
  );
  return animated ? (
    <MotionRow className={classes} {...props} />
  ) : (
    <TableRow className={classes} {...props} />
  );
}

export function DataTableCell({
  align = "left",
  mono = false,
  label,
  hideOnPhone = false,
  className,
  children,
  ...props
}: ComponentProps<typeof TableCell> & {
  align?: "left" | "right";
  mono?: boolean;
  /** The column's name, shown before the value when the row is a card on a phone. */
  label?: string;
  /** A minor column that is left out of the phone card. */
  hideOnPhone?: boolean;
}) {
  return (
    <TableCell
      data-label={label}
      className={cn(
        align === "right" && "text-right",
        mono && "admin-data",
        // On a phone every cell is its own line; a labelled one puts its name on the left.
        "max-sm:block max-sm:h-auto max-sm:border-0 max-sm:px-0 max-sm:py-0.5 max-sm:text-left",
        label &&
          "max-sm:before:text-ink-600 max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:gap-3 max-sm:text-right max-sm:before:shrink-0 max-sm:before:text-xs max-sm:before:font-normal max-sm:before:content-[attr(data-label)]",
        hideOnPhone && "max-sm:hidden",
        className,
      )}
      {...props}
    >
      {/* One block for the value, so a two-line value (a name and an email) stays together in the card. */}
      {label ? (
        <span className="contents max-sm:block max-sm:min-w-0 max-sm:text-right">{children}</span>
      ) : (
        children
      )}
    </TableCell>
  );
}

/** The main cell's link. Its `::after` stretches over the row (the row is `relative`). */
export function DataTableRowLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "text-ink-950 hover:text-brand-800 focus-visible:after:ring-brand-600 font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset",
        className,
      )}
      {...props}
    />
  );
}

/** Wraps anything clickable inside a row so it sits above the stretched link. */
export function DataTableInteractive({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn("relative z-10", className)} {...props} />;
}

/** The last cell: right-aligned, narrow, with its content above the stretched link. */
export function DataTableRowActions({ children }: { children: ReactNode }) {
  return (
    <TableCell className="w-12 text-right max-sm:absolute max-sm:top-2 max-sm:right-2 max-sm:block max-sm:h-auto max-sm:w-auto max-sm:p-0">
      <DataTableInteractive>{children}</DataTableInteractive>
    </TableCell>
  );
}

/** A full-width "nothing here" row. `columns` is the number of columns in the table. */
export function DataTableEmpty({
  columns,
  icon,
  title,
  description,
  action,
}: {
  columns: number;
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <TableRow className="max-sm:block">
      <TableCell colSpan={columns} className="h-auto p-0 max-sm:block">
        <EmptyState icon={icon} title={title} description={description} action={action} />
      </TableCell>
    </TableRow>
  );
}

/** Placeholder rows while data loads. */
export function DataTableSkeleton({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, row) => (
        <TableRow key={row} aria-hidden="true">
          {Array.from({ length: columns }, (_, column) => (
            <TableCell key={column}>
              <Skeleton className="h-4 w-full max-w-40" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}
