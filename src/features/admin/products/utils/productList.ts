import type { AdminProduct } from "@/features/admin/products/types";
import type { ProductCategory, ProductStatus } from "@/features/products/types/product";
import { FEATURED_PRODUCT_LIMIT } from "@/constants/business";

/** Pure list logic for the products table: filter, sort, and what the home page will show. */

export type ProductSortKey = "order" | "name" | "price-asc" | "price-desc";

export interface ProductListFilters {
  search: string;
  status: ProductStatus | "all";
  category: ProductCategory | "all";
  sort: ProductSortKey;
}

export const DEFAULT_FILTERS: ProductListFilters = {
  search: "",
  status: "all",
  category: "all",
  sort: "order",
};

export const STATUS_LABELS: Record<ProductStatus, string> = {
  active: "Active",
  out_of_stock: "Out of stock",
  archived: "Archived",
};

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  peptide: "Peptide",
  blend: "Blend",
  cosmetic: "Cosmetic",
  supply: "Supply",
};

function byOrder(a: AdminProduct, b: AdminProduct): number {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "en");
}

export function filterAndSortProducts(
  products: readonly AdminProduct[],
  filters: ProductListFilters,
): AdminProduct[] {
  const search = filters.search.trim().toLowerCase();

  const sorters: Record<ProductSortKey, (a: AdminProduct, b: AdminProduct) => number> = {
    order: byOrder,
    name: (a, b) => a.name.localeCompare(b.name, "en") || byOrder(a, b),
    "price-asc": (a, b) => a.priceCents - b.priceCents || byOrder(a, b),
    "price-desc": (a, b) => b.priceCents - a.priceCents || byOrder(a, b),
  };

  return products
    .filter((product) => filters.status === "all" || product.status === filters.status)
    .filter((product) => filters.category === "all" || product.category === filters.category)
    .filter(
      (product) =>
        !search ||
        product.name.toLowerCase().includes(search) ||
        product.slug.toLowerCase().includes(search),
    )
    .sort(sorters[filters.sort]);
}

/** The products the home page shows: the first featured active ones, in display order (D32). */
export function homePageProducts(products: readonly AdminProduct[]): AdminProduct[] {
  return products
    .filter((product) => product.featured && product.status === "active")
    .sort(byOrder)
    .slice(0, FEATURED_PRODUCT_LIMIT);
}

/** Reordering is only meaningful on the full list in display order. */
export function canReorder(filters: ProductListFilters): boolean {
  return (
    filters.sort === "order" &&
    filters.status === "all" &&
    filters.category === "all" &&
    filters.search.trim() === ""
  );
}

type SearchParams = Record<string, string | string[] | undefined>;

const SORT_KEYS: readonly ProductSortKey[] = ["order", "name", "price-asc", "price-desc"];

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/**
 * The list filters from the page address: `?status=active&category=blend&q=bpc&sort=name`.
 * Anything missing or not recognised falls back to the default, so a hand-edited address
 * never breaks the page. Pure.
 */
export function parseProductQuery(params: SearchParams): ProductListFilters {
  const status = firstValue(params.status);
  const category = firstValue(params.category);
  const sort = firstValue(params.sort);

  return {
    search: firstValue(params.q).slice(0, 100),
    status: status in STATUS_LABELS ? (status as ProductStatus) : "all",
    category: category in CATEGORY_LABELS ? (category as ProductCategory) : "all",
    sort: SORT_KEYS.includes(sort as ProductSortKey) ? (sort as ProductSortKey) : "order",
  };
}

/** The address for a set of filters. Defaults are left out, so the plain list is `/admin/products`. */
export function buildProductsHref(filters: ProductListFilters): string {
  const query = new URLSearchParams();
  if (filters.status !== "all") query.set("status", filters.status);
  if (filters.category !== "all") query.set("category", filters.category);
  if (filters.search.trim()) query.set("q", filters.search.trim());
  if (filters.sort !== "order") query.set("sort", filters.sort);

  const text = query.toString();
  return text ? `/admin/products?${text}` : "/admin/products";
}

/** How many products each status tab holds, counted over the whole list. Pure. */
export function countByStatus(
  products: readonly AdminProduct[],
): Record<ProductStatus | "all", number> {
  const counts = { all: products.length, active: 0, out_of_stock: 0, archived: 0 };
  for (const product of products) counts[product.status] += 1;
  return counts;
}

/** Moves the product `id` to the top or bottom of `order`. Returns the same list if it is there. */
export function moveToEdge(order: readonly string[], id: string, edge: "top" | "bottom"): string[] {
  const rest = order.filter((value) => value !== id);
  return edge === "top" ? [id, ...rest] : [...rest, id];
}
