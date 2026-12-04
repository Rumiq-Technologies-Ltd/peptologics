"use client";

import Link from "next/link";
import { MoreHorizontalIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface RowActionsMenuProps {
  /** Names the row for a screen reader, e.g. "Actions for PL-001036". */
  label: string;
  children: ReactNode;
}

/**
 * The "…" menu at the end of a row. Compose it from `RowActionsLink`, `RowActionsButton` and
 * `RowActionsSeparator`; put destructive items last, after a separator.
 */
export function RowActionsMenu({ label, children }: RowActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} className="size-9">
          <MoreHorizontalIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RowActionsLink({
  href,
  external = false,
  children,
}: {
  href: string;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <DropdownMenuItem asChild>
      {external ? (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      ) : (
        <Link href={href}>{children}</Link>
      )}
    </DropdownMenuItem>
  );
}

/** For client parents only: `onSelect` is a function. */
export function RowActionsButton({
  onSelect,
  danger = false,
  disabled,
  children,
}: {
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <DropdownMenuItem
      variant={danger ? "danger" : "default"}
      disabled={disabled}
      onSelect={onSelect}
    >
      {children}
    </DropdownMenuItem>
  );
}

export function RowActionsSeparator() {
  return <DropdownMenuSeparator />;
}
