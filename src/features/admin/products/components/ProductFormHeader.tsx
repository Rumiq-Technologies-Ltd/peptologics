"use client";

import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  RowActionsButton,
  RowActionsLink,
  RowActionsMenu,
  RowActionsSeparator,
} from "@/features/admin/components/RowActionsMenu";
import type { AdminProduct } from "@/features/admin/products/types";
import type { AdminRole } from "@/lib/admin/roles";

interface ProductHeaderMenuProps {
  product: AdminProduct;
  role: AdminRole;
  busy: boolean;
  onArchive: () => void;
  onRestore: () => void;
}

/** The "…" menu in the page header of a saved product. */
export function ProductHeaderMenu({
  product,
  role,
  busy,
  onArchive,
  onRestore,
}: ProductHeaderMenuProps) {
  const archived = product.status === "archived";

  return (
    <RowActionsMenu label={`More actions for ${product.name}`}>
      <RowActionsLink href={`/products/${product.slug}`} external>
        View on site
      </RowActionsLink>
      {role === "owner" ? (
        <RowActionsLink href={`/admin/lab-reports/${product.id}`}>Lab reports</RowActionsLink>
      ) : null}
      <RowActionsSeparator />
      {archived ? (
        <RowActionsButton onSelect={onRestore} disabled={busy}>
          <ArchiveRestoreIcon aria-hidden="true" /> Restore
        </RowActionsButton>
      ) : (
        <RowActionsButton onSelect={onArchive} disabled={busy}>
          <ArchiveIcon aria-hidden="true" /> Archive
        </RowActionsButton>
      )}
    </RowActionsMenu>
  );
}

/** Shown above the form while the product is archived. */
export function ArchivedBanner({ onRestore, busy }: { onRestore: () => void; busy: boolean }) {
  return (
    <Alert tone="warning" className="items-center justify-between gap-3">
      <p>This product is archived and hidden from the shop.</p>
      <Button type="button" size="sm" variant="outline" onClick={onRestore} disabled={busy}>
        Restore
      </Button>
    </Alert>
  );
}
