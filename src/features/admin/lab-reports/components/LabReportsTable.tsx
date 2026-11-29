"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CoaProductSummary } from "@/features/admin/lab-reports/types";
import {
  DEFAULT_COA_FILTERS,
  filterCoaProducts,
  type CoaListFilters,
} from "@/features/admin/lab-reports/utils/coaProductList";
import { COA_LABS } from "@/features/coa/constants/labs";
import { formatStrength } from "@/utils/formatStrength";

interface LabReportsTableProps {
  summaries: CoaProductSummary[];
  /** Start with the "no COA" filter on, as the home card's link asks. */
  initialNoCoaOnly?: boolean;
}

/**
 * Every product with its current lab report count and lab(s). Filtering runs here, over the whole
 * list the server sent, so it is instant. Changing a report happens on the product's own page.
 */
export function LabReportsTable({ summaries, initialNoCoaOnly = false }: LabReportsTableProps) {
  const [filters, setFilters] = useState<CoaListFilters>({
    ...DEFAULT_COA_FILTERS,
    noCoaOnly: initialNoCoaOnly,
  });

  const visible = useMemo(() => filterCoaProducts(summaries, filters), [summaries, filters]);
  const withoutCoa = summaries.filter((s) => s.hasNoCoa && s.product.status !== "archived").length;

  return (
    <div>
      <h1 className="text-ink-950 text-2xl font-bold">Lab reports</h1>
      <p className="text-ink-700 mt-2 text-sm">
        {withoutCoa === 0
          ? "Every active product has a lab report."
          : `${withoutCoa} active ${withoutCoa === 1 ? "product has" : "products have"} no lab report.`}
      </p>

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-medium">
          Search by name
          <Input
            type="search"
            className="bg-white dark:bg-white"
            value={filters.search}
            onChange={(event) => setFilters((c) => ({ ...c, search: event.target.value }))}
            placeholder="Name or web address"
          />
        </label>
        <label className="flex min-h-9 items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="size-4"
            checked={filters.noCoaOnly}
            onChange={(event) => setFilters((c) => ({ ...c, noCoaOnly: event.target.checked }))}
          />
          Only products with no lab report
        </label>
      </div>

      {summaries.length === 0 ? (
        <div className="border-ink-200 mt-6 rounded-lg border bg-white p-8 text-center">
          <p className="text-ink-950 font-medium">There are no products yet.</p>
          <p className="text-ink-700 mt-1 text-sm">
            Add a product first, then attach its lab reports.
          </p>
        </div>
      ) : visible.length === 0 ? (
        <div className="border-ink-200 mt-6 rounded-lg border bg-white p-8 text-center">
          <p className="text-ink-950 font-medium">No products match.</p>
          <p className="text-ink-700 mt-1 text-sm">Try a different search or clear the filter.</p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => setFilters(DEFAULT_COA_FILTERS)}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div
          role="region"
          aria-label="Lab reports table"
          tabIndex={0}
          className="border-ink-200 mt-4 overflow-x-auto rounded-lg border bg-white"
        >
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">Products and their current lab reports</caption>
            <thead className="border-ink-200 text-ink-600 border-b text-xs uppercase">
              <tr>
                <th scope="col" className="p-3">
                  Product
                </th>
                <th scope="col" className="p-3">
                  Current reports
                </th>
                <th scope="col" className="p-3">
                  Laboratory
                </th>
                <th scope="col" className="p-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-ink-200 divide-y">
              {visible.map(({ product, currentCount, labs, hasOtherCompanyReport, hasNoCoa }) => (
                <tr key={product.id}>
                  <td className="p-3">
                    <Link
                      href={`/admin/lab-reports/${product.id}`}
                      className="text-ink-950 font-medium underline-offset-4 hover:underline"
                    >
                      {product.name}
                    </Link>
                    <p className="text-ink-600 font-mono text-xs">
                      {formatStrength(product.strength, product.strengthUnit as "mg" | "ml")} ·{" "}
                      {product.slug}
                      {product.status === "archived" ? " · archived" : ""}
                    </p>
                  </td>
                  <td className="p-3 font-mono">{currentCount}</td>
                  <td className="p-3">
                    {hasNoCoa ? (
                      <Badge className="bg-amber-100 text-amber-900">No COA</Badge>
                    ) : (
                      <span>
                        {[
                          ...labs.map((id) => COA_LABS[id].shortName),
                          ...(hasOtherCompanyReport ? ["Other company"] : []),
                        ].join(", ")}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <Link
                      href={`/admin/lab-reports/${product.id}`}
                      className="text-primary text-sm font-medium underline underline-offset-4"
                    >
                      Manage<span className="sr-only"> lab reports for {product.name}</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
