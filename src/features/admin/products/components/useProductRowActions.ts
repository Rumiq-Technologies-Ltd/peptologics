"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  setProductFeaturedAction,
  setProductStatusAction,
  updateProductAction,
} from "@/features/admin/products/actions/productActions";
import type { ProductActionResult } from "@/features/admin/products/actions/actionResult";
import type { AdminProduct } from "@/features/admin/products/types";
import { useReversibleAction } from "@/features/admin/hooks/useReversibleAction";
import type { ProductStatus } from "@/features/products/types/product";

/**
 * Saves a status change. Restoring always means "active" (the existing restore); going back to
 * "out of stock", which only an Undo can ask for, is a plain edit of the status.
 */
export function saveProductStatus(
  productId: string,
  version: number,
  status: ProductStatus,
): Promise<ProductActionResult> {
  return status === "out_of_stock"
    ? updateProductAction(productId, version, { status })
    : setProductStatusAction(productId, version, status);
}

/**
 * The one-click changes on a product row: Featured, Archive and Restore. Each runs through
 * `useReversibleAction`: the row shows the new value at once, the success toast (with Undo)
 * appears only after the server confirms, and a failure puts the old value back.
 *
 * The product's lock version moves on after every save, so it is kept in a ref and updated
 * from each answer: an Undo, which can run after the row was refreshed, uses the latest one.
 */
export function useProductRowActions(product: AdminProduct): {
  current: AdminProduct;
  pending: boolean;
  setFeatured: (featured: boolean) => Promise<boolean>;
  setStatus: (status: ProductStatus) => Promise<boolean>;
} {
  const router = useRouter();
  const [current, setCurrent] = useState(product);
  const [seenVersion, setSeenVersion] = useState(product.version);
  const versionRef = useRef(product.version);

  // A refreshed list brings a newer saved copy of this product: show it.
  if (product.version !== seenVersion) {
    setSeenVersion(product.version);
    setCurrent(product);
  }
  useEffect(() => {
    versionRef.current = current.version;
  }, [current.version]);

  /** Records the saved copy and refreshes the list; a version conflict refreshes too. */
  function settle(result: ProductActionResult): { success: boolean; message?: string } {
    if (result.success) {
      if (result.product) {
        versionRef.current = result.product.version;
        setCurrent(result.product);
      }
      router.refresh();
      return { success: true };
    }
    if (result.code === "VERSION_CONFLICT") router.refresh();
    return { success: false, message: result.message };
  }

  const featured = useReversibleAction<boolean>({
    run: async (value) =>
      settle(await setProductFeaturedAction(product.id, versionRef.current, value)),
    apply: (value) => setCurrent((c) => ({ ...c, featured: value })),
    successMessage: (next) =>
      next ? `${product.name} is now featured.` : `${product.name} is no longer featured.`,
  });

  const status = useReversibleAction<ProductStatus>({
    run: async (value) => settle(await saveProductStatus(product.id, versionRef.current, value)),
    apply: (value) => setCurrent((c) => ({ ...c, status: value })),
    successMessage: (next) =>
      next === "archived" ? `Archived ${product.name}.` : `Restored ${product.name}.`,
  });

  return {
    current,
    pending: featured.pending || status.pending,
    setFeatured: (value) => featured.execute(value, current.featured),
    setStatus: (value) => status.execute(value, current.status),
  };
}
