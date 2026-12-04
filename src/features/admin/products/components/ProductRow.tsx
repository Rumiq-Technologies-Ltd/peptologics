"use client";

import { Loader2Icon, StarIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DataTableCell,
  DataTableInteractive,
  DataTableRow,
  DataTableRowActions,
  DataTableRowLink,
} from "@/features/admin/components/DataTable";
import {
  RowActionsButton,
  RowActionsLink,
  RowActionsMenu,
  RowActionsSeparator,
} from "@/features/admin/components/RowActionsMenu";
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import type { AdminProduct } from "@/features/admin/products/types";
import type { AdminRole } from "@/lib/admin/roles";
import { cn } from "@/utils/cn";
import { formatCurrency } from "@/utils/formatCurrency";
import { formatStrength } from "@/utils/formatStrength";

import { ProductThumb } from "./ProductThumb";
import { useProductRowActions } from "./useProductRowActions";

/** One product in the normal list. Only this row shows a spinner while it is saving. */
export function ProductRow({ product, role }: { product: AdminProduct; role: AdminRole }) {
  const { current, pending, setFeatured, setStatus } = useProductRowActions(product);
  const archived = current.status === "archived";
  const featuredLabel = `${current.featured ? "Remove" : "Mark"} ${current.name} ${current.featured ? "from" : "as"} featured`;

  return (
    <DataTableRow className={cn(archived && "bg-ink-50/70 text-ink-600")} aria-busy={pending}>
      <DataTableCell>
        <div className="flex items-center gap-3">
          <ProductThumb src={current.imageUrl} name={current.name} />
          <DataTableRowLink href={`/admin/products/${current.id}`}>{current.name}</DataTableRowLink>
        </div>
      </DataTableCell>
      <DataTableCell
        label="Web address"
        hideOnPhone
        mono
        className="text-ink-600 max-w-48 truncate"
      >
        {current.slug}
      </DataTableCell>
      <DataTableCell label="Strength" mono>
        {formatStrength(current.strength, current.strengthUnit)}
      </DataTableCell>
      <DataTableCell label="Price" align="right" mono>
        {formatCurrency(current.priceCents)}
      </DataTableCell>
      <DataTableCell label="Status">
        <StatusBadge domain="product" status={current.status} />
      </DataTableCell>
      <DataTableCell label="Featured">
        <DataTableInteractive>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-pressed={current.featured}
                aria-label={featuredLabel}
                disabled={pending}
                onClick={() => void setFeatured(!current.featured)}
              >
                <StarIcon
                  aria-hidden="true"
                  className={cn(current.featured && "fill-amber-400 text-amber-500")}
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {current.featured
                ? "Featured: shown on the home page when among the first three"
                : "Feature on the home page"}
            </TooltipContent>
          </Tooltip>
        </DataTableInteractive>
      </DataTableCell>
      <DataTableRowActions>
        {pending ? (
          <Loader2Icon
            role="status"
            aria-label={`Saving ${current.name}`}
            className="text-ink-600 mx-auto size-4 animate-spin"
          />
        ) : (
          <RowActionsMenu label={`Actions for ${current.name}`}>
            <RowActionsLink href={`/admin/products/${current.id}`}>Edit</RowActionsLink>
            <RowActionsLink href={`/products/${current.slug}`} external>
              View on site
            </RowActionsLink>
            {role === "owner" ? (
              <RowActionsLink href={`/admin/lab-reports/${current.id}`}>Lab reports</RowActionsLink>
            ) : null}
            <RowActionsSeparator />
            {archived ? (
              <RowActionsButton onSelect={() => void setStatus("active")}>Restore</RowActionsButton>
            ) : (
              <RowActionsButton onSelect={() => void setStatus("archived")}>
                Archive
              </RowActionsButton>
            )}
          </RowActionsMenu>
        )}
      </DataTableRowActions>
    </DataTableRow>
  );
}
