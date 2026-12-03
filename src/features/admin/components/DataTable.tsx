import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/utils/cn";

import { EmptyState } from "./EmptyState";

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
      <Table className={className} {...props} />
    </div>
  );
}

export function DataTableHeader({ children }: { children: ReactNode }) {
  return (
    <TableHeader className="sticky top-0 z-10">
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

export const DataTableBody = TableBody;

export function DataTableRow({ className, ...props }: ComponentProps<typeof TableRow>) {
  return (
    <TableRow
      className={cn("hover:bg-ink-50 has-[a:focus-visible]:bg-ink-50", className)}
      {...props}
    />
  );
}

export function DataTableCell({
  align = "left",
  mono = false,
  className,
  ...props
}: ComponentProps<typeof TableCell> & { align?: "left" | "right"; mono?: boolean }) {
  return (
    <TableCell
      className={cn(align === "right" && "text-right", mono && "admin-data", className)}
      {...props}
    />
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
    <TableCell className="w-12 text-right">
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
    <TableRow>
      <TableCell colSpan={columns} className="h-auto p-0">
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
