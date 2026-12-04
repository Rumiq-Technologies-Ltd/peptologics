"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AlertTriangleIcon, PlusIcon, TagIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
  DataTableRowActions,
  DataTableRowLink,
} from "@/features/admin/components/DataTable";
import { FilterBar } from "@/features/admin/components/FilterBar";
import { PageHeader } from "@/features/admin/components/PageHeader";
import {
  RowActionsButton,
  RowActionsLink,
  RowActionsMenu,
  RowActionsSeparator,
} from "@/features/admin/components/RowActionsMenu";
import { SearchInput } from "@/features/admin/components/SearchInput";
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import { StatusTabs } from "@/features/admin/components/StatusTabs";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import {
  STATUS_LABELS,
  describeAppliesTo,
  describeValue,
  discountTitle,
  filterDiscounts,
  type DiscountListFilters,
} from "@/features/admin/discounts/utils/discountDisplay";
import {
  buildDiscountsHref,
  countByDiscountStatus,
} from "@/features/admin/discounts/utils/discountList";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { notify } from "@/features/admin/utils/notify";
import { discountDisplayCode } from "@/features/discounts/utils/evaluate";
import { cn } from "@/utils/cn";
import { formatCurrencyExact } from "@/utils/formatCurrency";

import { TurnOffDiscountDialog } from "./TurnOffDiscountDialog";
import { useDiscountTurnedOff } from "./useDiscountTurnedOff";

const SEARCH_DELAY_MS = 300;
const COLUMNS = 6;

interface DiscountsListProps {
  discounts: AdminDiscount[];
  /** By discount id: chosen products that no active product matches any more. */
  warnings?: Record<string, string[]>;
  /** From the page address: `?status=`, `?method=`, `?q=`. */
  filters: DiscountListFilters;
}

/**
 * The discounts list. The server sends the whole list (a handful of discounts); the status tab,
 * method and search live in the address and filter it here.
 */
export function DiscountsList({ discounts, warnings = {}, filters }: DiscountsListProps) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [typed, setTyped] = useState(filters.search);
  const latest = useRef(filters);
  useEffect(() => {
    latest.current = filters;
  }, [filters]);

  const navigate = useCallback(
    (next: DiscountListFilters): void => {
      startNavigation(() => router.replace(buildDiscountsHref(next), { scroll: false }));
    },
    [router],
  );

  // Search waits for a pause in typing before it writes the address.
  useEffect(() => {
    if (typed === latest.current.search) return;
    const timer = setTimeout(() => navigate({ ...latest.current, search: typed }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed, navigate]);

  const counts = useMemo(() => countByDiscountStatus(discounts), [discounts]);
  const visible = useMemo(() => filterDiscounts(discounts, filters), [discounts, filters]);
  const turnOff = useDiscountTurnedOff();
  const filtered =
    filters.status !== "all" || filters.method !== "all" || filters.search.trim() !== "";

  async function copyCode(discount: AdminDiscount): Promise<void> {
    try {
      await navigator.clipboard.writeText(discountDisplayCode(discount));
      notify.success("Code copied.");
    } catch {
      notify.error("The code could not be copied. Select it on the discount's page instead.");
    }
  }

  const tab = (status: DiscountListFilters["status"], label: string) => ({
    label,
    count: counts[status],
    href: buildDiscountsHref({ ...filters, status }),
    active: filters.status === status,
  });

  return (
    <div>
      <PageHeader
        title="Discounts"
        description="Discount codes and automatic discounts. One discount applies to each inquiry: the best automatic one, or the typed code if it is worth more. Turn a discount off instead of deleting it."
        actions={
          <Link href="/admin/discounts/new" className={buttonVariants()}>
            <PlusIcon aria-hidden="true" />
            Create discount
          </Link>
        }
      />

      <StatusTabs
        label="Discount status"
        tabs={[
          tab("all", "All"),
          ...(Object.entries(STATUS_LABELS) as [DiscountListFilters["status"], string][]).map(
            ([status, label]) => tab(status, label),
          ),
        ]}
      />

      <FilterBar>
        <SearchInput
          label="Search by name or code"
          placeholder="Search name or code"
          value={typed}
          onValueChange={setTyped}
        />
        <Select
          value={filters.method}
          onValueChange={(method) =>
            navigate({ ...filters, method: method as DiscountListFilters["method"] })
          }
        >
          <SelectTrigger aria-label="Method" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All methods</SelectItem>
            <SelectItem value="code">Discount code</SelectItem>
            <SelectItem value="automatic">Automatic</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <div className={cn(navigating && "opacity-70 transition-opacity")}>
        <DataTable className="min-w-[46rem]">
          <DataTableHeader>
            <DataTableHeadCell>Discount</DataTableHeadCell>
            <DataTableHeadCell>Status</DataTableHeadCell>
            <DataTableHeadCell>Value</DataTableHeadCell>
            <DataTableHeadCell>Used</DataTableHeadCell>
            <DataTableHeadCell>Dates</DataTableHeadCell>
            <DataTableHeadCell className="w-12">
              <span className="sr-only">Actions</span>
            </DataTableHeadCell>
          </DataTableHeader>
          <DataTableBody>
            {discounts.length === 0 ? (
              <DataTableEmpty
                columns={COLUMNS}
                icon={TagIcon}
                title="No discounts yet"
                description="Create one to offer a code or an automatic discount."
                action={
                  <Link href="/admin/discounts/new" className={buttonVariants()}>
                    Create discount
                  </Link>
                }
              />
            ) : visible.length === 0 ? (
              <DataTableEmpty
                columns={COLUMNS}
                icon={TagIcon}
                title="No discounts match"
                description="Try a different search or clear the filters."
                action={
                  filtered ? (
                    <Link
                      href="/admin/discounts"
                      className={buttonVariants({ variant: "outline" })}
                    >
                      Clear filters
                    </Link>
                  ) : null
                }
              />
            ) : (
              visible.map((discount) => (
                <DataTableRow
                  key={discount.id}
                  className={cn(discount.status === "turned_off" && "text-ink-600")}
                >
                  <DataTableCell>
                    <DataTableRowLink href={`/admin/discounts/${discount.id}`}>
                      {discountTitle(discount)}
                    </DataTableRowLink>
                    <p className="text-ink-600 mt-0.5 text-xs">
                      {discount.method === "code" ? `Code · ${discount.label}` : "Automatic"} ·{" "}
                      {describeAppliesTo(discount)}
                    </p>
                    {(warnings[discount.id] ?? []).map((warning) => (
                      <p
                        key={warning}
                        role="alert"
                        className="text-warning mt-1 text-xs font-medium"
                      >
                        <AlertTriangleIcon aria-hidden="true" className="mr-1 inline size-3.5" />
                        {warning}
                      </p>
                    ))}
                  </DataTableCell>
                  <DataTableCell label="Status">
                    <StatusBadge domain="discount" status={discount.status} />
                  </DataTableCell>
                  <DataTableCell label="Value" mono>
                    {describeValue(discount)}
                  </DataTableCell>
                  <DataTableCell label="Used">
                    <span className="admin-data">
                      {discount.useCount}
                      {discount.maxUses !== null ? ` of ${discount.maxUses}` : ""}
                    </span>
                    <p className="text-ink-600 text-xs">
                      {formatCurrencyExact(discount.totalDiscountCents)} given
                    </p>
                  </DataTableCell>
                  <DataTableCell label="Dates" hideOnPhone className="text-ink-700 text-xs">
                    <p>
                      From <LocalTime value={discount.startsAt} />
                    </p>
                    <p>
                      {discount.endsAt ? (
                        <>
                          To <LocalTime value={discount.endsAt} />
                        </>
                      ) : (
                        "No end date"
                      )}
                    </p>
                  </DataTableCell>
                  <DataTableRowActions>
                    <RowActionsMenu label={`Actions for ${discountTitle(discount)}`}>
                      <RowActionsLink href={`/admin/discounts/${discount.id}`}>Edit</RowActionsLink>
                      {discount.method === "code" ? (
                        <RowActionsButton onSelect={() => void copyCode(discount)}>
                          Copy code
                        </RowActionsButton>
                      ) : null}
                      <RowActionsSeparator />
                      <RowActionsButton
                        disabled={turnOff.pending}
                        onSelect={() => turnOff.request(discount)}
                      >
                        {discount.turnedOff ? "Turn back on" : "Turn off…"}
                      </RowActionsButton>
                    </RowActionsMenu>
                  </DataTableRowActions>
                </DataTableRow>
              ))
            )}
          </DataTableBody>
        </DataTable>
      </div>

      <TurnOffDiscountDialog
        discount={turnOff.confirming}
        busy={turnOff.pending}
        onCancel={turnOff.cancel}
        onConfirm={turnOff.confirm}
      />
    </div>
  );
}
