"use client";

import { AnimatePresence, type HTMLMotionProps } from "motion/react";
import * as m from "motion/react-m";
import type { ComponentProps } from "react";

import { TableBody } from "@/components/ui/table";
import { cn } from "@/utils/cn";

/**
 * The moving parts of `DataTable`, kept in their own client file so the rest of the table stays
 * server-safe. A row that leaves fades out, and the rows below close the gap smoothly; a row that
 * comes back (Undo) fades in. Rows present at first paint do not animate at all.
 */
export function MotionRow({ className, ...props }: ComponentProps<"tr">) {
  return (
    <m.tr
      data-slot="table-row"
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={cn("relative", className)}
      {...(props as HTMLMotionProps<"tr">)}
    />
  );
}

export function MotionBody({ className, children, ...props }: ComponentProps<"tbody">) {
  return (
    <TableBody className={className} {...props}>
      <AnimatePresence initial={false}>{children}</AnimatePresence>
    </TableBody>
  );
}
