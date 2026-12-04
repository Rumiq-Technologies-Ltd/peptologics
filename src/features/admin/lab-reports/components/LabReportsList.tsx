"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { FlaskConicalIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
  DataTableRowLink,
} from "@/features/admin/components/DataTable";
import { FilterBar } from "@/features/admin/components/FilterBar";
import { MetricCard } from "@/features/admin/components/MetricCard";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { SearchInput } from "@/features/admin/components/SearchInput";
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import { StatusTabs } from "@/features/admin/components/StatusTabs";
import type { CoaProductSummary } from "@/features/admin/lab-reports/types";
import {
  buildCoaListHref,
  coaListFigures,
  filterCoaProducts,
  type CoaTab,
} from "@/features/admin/lab-reports/utils/coaProductList";
import { COA_LABS } from "@/features/coa/constants/labs";
import type { ProductStatus } from "@/features/products/types/product";
import { cn } from "@/utils/cn";
import { formatStrength } from "@/utils/formatStrength";

interface LabReportsListProps {
  summaries: CoaProductSummary[];
  /** From the page address: `?filter=none` is the Missing COA tab. */
  tab: CoaTab;
  /** From the page address: `?q=`. */
  search: string;
}

const SEARCH_DELAY_MS = 300;
const COLUMNS = 5;

function laboratoryText({ labs, hasOtherCompanyReport }: CoaProductSummary): string {
  const names = [
    ...labs.map((id) => COA_LABS[id].shortName),
    ...(hasOtherCompanyReport ? ["Other company"] : []),
  ];
  return names.length > 0 ? names.join(", ") : "—";
}

/**
 * Every product with its current lab report count and laboratory. The server sends the whole list
 * (about thirty products); the tab and search are kept in the address and filter it here.
 */
export function LabReportsList({ summaries, tab, search }: LabReportsListProps) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [typed, setTyped] = useState(search);
  const latest = useRef({ tab, search });
  useEffect(() => {
    latest.current = { tab, search };
  }, [tab, search]);

  const navigate = useCallback(
    (next: { tab: CoaTab; search: string }): void => {
      startNavigation(() => router.replace(buildCoaListHref(next), { scroll: false }));
    },
    [router],
  );

  // Search waits for a pause in typing before it writes the address.
  useEffect(() => {
    if (typed === latest.current.search) return;
    const timer = setTimeout(
      () => navigate({ tab: latest.current.tab, search: typed }),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [typed, navigate]);

  const figures = useMemo(() => coaListFigures(summaries), [summaries]);
  const visible = useMemo(
    () => filterCoaProducts(summaries, { search, noCoaOnly: tab === "none" }),
    [summaries, search, tab],
  );
  const noCoaRows = summaries.filter((summary) => summary.hasNoCoa).length;

  const emptyCatalog = summaries.length === 0;
  const nothingMissing = !emptyCatalog && tab === "none" && search.trim() === "" && noCoaRows === 0;

  return (
    <div>
      <PageHeader
        title="Lab reports"
        description="Certificates of analysis for each product. Open a product to add or change its reports."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Missing a COA"
          value={figures.missing}
          hint={
            figures.missing === 0
              ? "Every active product has a lab report"
              : "active products with no lab report"
          }
          tone={figures.missing > 0 ? "attention" : "default"}
          href={buildCoaListHref({ tab: "none", search: "" })}
        />
        <MetricCard
          label="Products with current reports"
          value={figures.withCurrent}
          hint={`of ${summaries.length} products`}
        />
        <MetricCard
          label="Current reports"
          value={figures.totalCurrent}
          hint="across all products"
        />
      </div>

      <StatusTabs
        label="Lab report filter"
        tabs={[
          {
            label: "All",
            count: summaries.length,
            href: buildCoaListHref({ tab: "all", search }),
            active: tab === "all",
          },
          {
            label: "Missing COA",
            count: noCoaRows,
            href: buildCoaListHref({ tab: "none", search }),
            active: tab === "none",
          },
        ]}
      />

      <FilterBar>
        <SearchInput
          label="Search by name or web address"
          placeholder="Search name or web address"
          value={typed}
          onValueChange={setTyped}
        />
      </FilterBar>

      <div className={cn(navigating && "opacity-70 transition-opacity")}>
        <DataTable className="min-w-[40rem]">
          <DataTableHeader>
            <DataTableHeadCell>Product</DataTableHeadCell>
            <DataTableHeadCell>Strength</DataTableHeadCell>
            <DataTableHeadCell>Laboratory</DataTableHeadCell>
            <DataTableHeadCell align="right">Current reports</DataTableHeadCell>
            <DataTableHeadCell>Status</DataTableHeadCell>
          </DataTableHeader>
          <DataTableBody>
            {emptyCatalog ? (
              <DataTableEmpty
                columns={COLUMNS}
                icon={FlaskConicalIcon}
                title="No products yet"
                description="Add a product first, then attach its lab reports."
                action={
                  <Link href="/admin/products/new" className={buttonVariants()}>
                    Add product
                  </Link>
                }
              />
            ) : nothingMissing ? (
              <DataTableEmpty
                columns={COLUMNS}
                icon={FlaskConicalIcon}
                title="Every active product has a lab report"
                description="Nothing is missing a COA right now."
                action={
                  <Link
                    href="/admin/lab-reports"
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Show all products
                  </Link>
                }
              />
            ) : visible.length === 0 ? (
              <DataTableEmpty
                columns={COLUMNS}
                icon={FlaskConicalIcon}
                title="No products match"
                description="Try a different search or clear the filters."
                action={
                  <Link
                    href="/admin/lab-reports"
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Clear filters
                  </Link>
                }
              />
            ) : (
              visible.map((summary) => {
                const { product, currentCount, hasNoCoa } = summary;
                return (
                  <DataTableRow
                    key={product.id}
                    className={cn(product.status === "archived" && "bg-ink-50/70 text-ink-600")}
                  >
                    <DataTableCell>
                      <DataTableRowLink href={`/admin/lab-reports/${product.id}`}>
                        {product.name}
                      </DataTableRowLink>
                    </DataTableCell>
                    <DataTableCell label="Strength" mono>
                      {formatStrength(product.strength, product.strengthUnit as "mg" | "ml")}
                    </DataTableCell>
                    <DataTableCell label="Laboratory">{laboratoryText(summary)}</DataTableCell>
                    <DataTableCell label="Current reports" align="right" mono>
                      {currentCount}
                    </DataTableCell>
                    <DataTableCell label="Status">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge domain="product" status={product.status as ProductStatus} />
                        {hasNoCoa ? <StatusBadge domain="flag" status="no_coa" /> : null}
                      </div>
                    </DataTableCell>
                  </DataTableRow>
                );
              })
            )}
          </DataTableBody>
        </DataTable>
      </div>
    </div>
  );
}
