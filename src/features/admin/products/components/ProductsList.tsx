"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";
import { ArrowDownUpIcon, InfoIcon, PackageIcon, PlusIcon } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DataTable,
  DataTableBody,
  DataTableEmpty,
  DataTableHeadCell,
  DataTableHeader,
} from "@/features/admin/components/DataTable";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { StatusTabs } from "@/features/admin/components/StatusTabs";
import { useUnsavedChangesGuard } from "@/features/admin/hooks/useUnsavedChangesGuard";
import { notify } from "@/features/admin/utils/notify";
import { setProductOrderAction } from "@/features/admin/products/actions/productActions";
import type { AdminProduct } from "@/features/admin/products/types";
import {
  DEFAULT_FILTERS,
  STATUS_LABELS,
  buildProductsHref,
  canReorder,
  countByStatus,
  filterAndSortProducts,
  homePageProducts,
  type ProductListFilters,
} from "@/features/admin/products/utils/productList";
import type { AdminRole } from "@/lib/admin/roles";
import { cn } from "@/utils/cn";

import { ProductRow } from "./ProductRow";
import { ProductsToolbar } from "./ProductsToolbar";
import { ReorderBar } from "./ReorderBar";
import { ReorderTable } from "./ReorderTable";

interface ProductsListProps {
  /** Every product, in display order. */
  products: AdminProduct[];
  /** From the page address. */
  filters: ProductListFilters;
  role: AdminRole;
}

export const REORDER_DISABLED_REASON =
  "Reordering is available on the All tab with no search or category filter, sorted by display order.";

const TAB_STATUSES = ["all", "active", "out_of_stock", "archived"] as const;

/**
 * The products screen: tabs and filters (kept in the address), the table, and reorder mode.
 * The server sends the whole list (about thirty products) and filters it here; every change
 * goes through a server action and then refreshes the page.
 */
export function ProductsList({ products, filters, role }: ProductsListProps) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [saving, startSaving] = useTransition();

  const visible = useMemo(() => filterAndSortProducts(products, filters), [products, filters]);
  const counts = useMemo(() => countByStatus(products), [products]);
  const homeProducts = useMemo(() => homePageProducts(products), [products]);
  const savedIds = useMemo(
    () => filterAndSortProducts(products, DEFAULT_FILTERS).map((product) => product.id),
    [products],
  );

  const [reordering, setReordering] = useState(false);
  const [order, setOrder] = useState<string[]>(savedIds);
  const [error, setError] = useState<{ message: string; reload: boolean } | null>(null);

  const canStartReorder = canReorder(filters) && products.length > 1;
  const dirty = useUnsavedChangesGuard(reordering ? savedIds : order, order);
  const orderedProducts = useMemo(() => {
    const byId = new Map(products.map((product) => [product.id, product]));
    return order.flatMap((id) => byId.get(id) ?? []);
  }, [order, products]);

  const changeFilters = useCallback(
    (next: ProductListFilters): void => {
      startNavigation(() => router.replace(buildProductsHref(next), { scroll: false }));
    },
    [router],
  );

  function startReorder(): void {
    setOrder(savedIds);
    setError(null);
    setReordering(true);
  }

  function stopReorder(): void {
    setReordering(false);
    setError(null);
    setOrder(savedIds);
  }

  function save(): void {
    setError(null);
    startSaving(async () => {
      const result = await setProductOrderAction(order);
      if (result.success) {
        notify.success(result.message);
        setReordering(false);
        router.refresh();
        return;
      }
      // Stay in reorder mode with the person's order, and say what went wrong.
      setError({ message: result.message, reload: result.code === "LIST_CHANGED" });
      notify.error(result.message);
    });
  }

  function reload(): void {
    stopReorder();
    router.refresh();
  }

  const reorderButton = (
    <Button
      type="button"
      variant="outline"
      onClick={startReorder}
      disabled={!canStartReorder || reordering}
    >
      <ArrowDownUpIcon aria-hidden="true" /> Reorder
    </Button>
  );

  return (
    <div>
      <PageHeader
        title="Products"
        actions={
          <>
            {products.length > 1 && !reordering ? (
              canStartReorder ? (
                reorderButton
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    {/* A disabled button takes no focus or hover, so the span carries the tooltip. */}
                    <span
                      tabIndex={0}
                      className="inline-flex rounded-md"
                      aria-describedby="reorder-why"
                    >
                      {reorderButton}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent id="reorder-why">{REORDER_DISABLED_REASON}</TooltipContent>
                </Tooltip>
              )
            ) : null}
            <Link href="/admin/products/new" className={buttonVariants()}>
              <PlusIcon aria-hidden="true" /> Add product
            </Link>
          </>
        }
      />

      <Alert tone="info" className="mb-4">
        <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <p>
          The home page shows:{" "}
          <strong>
            {homeProducts.map((product) => product.name).join(", ") || "no products yet"}
          </strong>{" "}
          (the first three featured active products, in display order).
        </p>
      </Alert>

      {reordering ? (
        <>
          <ReorderTable products={orderedProducts} onOrderChange={setOrder} />
          <ReorderBar
            dirty={dirty}
            saving={saving}
            error={error}
            onSave={save}
            onCancel={stopReorder}
            onReload={reload}
          />
        </>
      ) : (
        <div className={cn(navigating && "opacity-70 transition-opacity")}>
          <StatusTabs
            label="Product status"
            tabs={TAB_STATUSES.map((status) => ({
              label: status === "all" ? "All" : STATUS_LABELS[status],
              count: counts[status],
              href: buildProductsHref({ ...filters, status }),
              active: filters.status === status,
            }))}
          />
          <ProductsToolbar filters={filters} onChange={changeFilters} />

          <DataTable className="min-w-[46rem]">
            <DataTableHeader>
              <DataTableHeadCell>Product</DataTableHeadCell>
              <DataTableHeadCell>Web address</DataTableHeadCell>
              <DataTableHeadCell>Strength</DataTableHeadCell>
              <DataTableHeadCell align="right">Price</DataTableHeadCell>
              <DataTableHeadCell>Status</DataTableHeadCell>
              <DataTableHeadCell>Featured</DataTableHeadCell>
              <DataTableHeadCell className="w-12">
                <span className="sr-only">Actions</span>
              </DataTableHeadCell>
            </DataTableHeader>
            <DataTableBody>
              {products.length === 0 ? (
                <DataTableEmpty
                  columns={7}
                  icon={PackageIcon}
                  title="No products yet"
                  description="Add the first product to put it in the shop."
                  action={
                    <Link href="/admin/products/new" className={buttonVariants()}>
                      <PlusIcon aria-hidden="true" /> Add product
                    </Link>
                  }
                />
              ) : visible.length === 0 ? (
                <DataTableEmpty
                  columns={7}
                  icon={PackageIcon}
                  title="No products match"
                  description="Try a different search or clear the filters."
                  action={
                    <Link href="/admin/products" className={buttonVariants({ variant: "outline" })}>
                      Clear filters
                    </Link>
                  }
                />
              ) : (
                visible.map((product) => (
                  <ProductRow key={product.id} product={product} role={role} />
                ))
              )}
            </DataTableBody>
          </DataTable>
        </div>
      )}
    </div>
  );
}
