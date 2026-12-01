import type { CoaProductSummary } from "@/features/admin/lab-reports/types";

/** The lab-reports list's filters. Run in the browser over the whole list (about thirty products). */
export interface CoaListFilters {
  search: string;
  /** Show only products with no current report. */
  noCoaOnly: boolean;
}

export const DEFAULT_COA_FILTERS: CoaListFilters = { search: "", noCoaOnly: false };

export function filterCoaProducts(
  summaries: readonly CoaProductSummary[],
  { search, noCoaOnly }: CoaListFilters,
): CoaProductSummary[] {
  const needle = search.trim().toLowerCase();

  return summaries.filter((summary) => {
    if (noCoaOnly && !summary.hasNoCoa) return false;
    if (!needle) return true;

    return (
      summary.product.name.toLowerCase().includes(needle) ||
      summary.product.slug.toLowerCase().includes(needle)
    );
  });
}
