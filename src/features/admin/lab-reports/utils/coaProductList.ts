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

/** The lab-reports list's tabs: everything, or only products with no current report. */
export type CoaTab = "all" | "none";

/** `?filter=` from the address bar: only "none" is meaningful (the dashboard card links to it). */
export function parseCoaTab(value: string | undefined): CoaTab {
  return value === "none" ? "none" : "all";
}

/** The list's address, keeping the tab and the search. Defaults are left out. */
export function buildCoaListHref({ tab, search }: { tab: CoaTab; search: string }): string {
  const params = new URLSearchParams();
  if (tab === "none") params.set("filter", "none");
  if (search.trim()) params.set("q", search.trim());
  const text = params.toString();
  return text ? `/admin/lab-reports?${text}` : "/admin/lab-reports";
}

export interface CoaListFigures {
  /** Active products with no current or previous report: what the dashboard counts. */
  missing: number;
  /** Products that have at least one current report. */
  withCurrent: number;
  /** Current reports across all products. */
  totalCurrent: number;
}

export function coaListFigures(summaries: readonly CoaProductSummary[]): CoaListFigures {
  return {
    missing: summaries.filter((s) => s.hasNoCoa && s.product.status !== "archived").length,
    withCurrent: summaries.filter((s) => s.currentCount > 0).length,
    totalCurrent: summaries.reduce((sum, s) => sum + s.currentCount, 0),
  };
}
