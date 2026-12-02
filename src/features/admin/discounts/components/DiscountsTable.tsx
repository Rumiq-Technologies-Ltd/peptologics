"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { AlertTriangleIcon, PlusIcon } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setDiscountTurnedOffAction } from "@/features/admin/discounts/actions/discountActions";
import type { DiscountActionResult } from "@/features/admin/discounts/actions/actionResult";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import {
  DEFAULT_DISCOUNT_FILTERS,
  STATUS_BADGE,
  STATUS_LABELS,
  describeAppliesTo,
  describeValue,
  discountTitle,
  filterDiscounts,
  type DiscountListFilters,
} from "@/features/admin/discounts/utils/discountDisplay";
import { TurnOffDiscountDialog } from "./TurnOffDiscountDialog";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { formatCurrencyExact } from "@/utils/formatCurrency";
import { cn } from "@/utils/cn";

const SELECT_CLASS =
  "border-input bg-background h-9 rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:ring-ring outline-none";

/**
 * The discounts list. Filtering runs here over the whole list the server sent (a handful of
 * discounts), so it is instant. Turn off and Turn back on go through a server action; the page is
 * then refreshed so the list always shows what is saved.
 */
export function DiscountsTable({
  discounts,
  warnings = {},
}: {
  discounts: AdminDiscount[];
  /** By discount id: chosen products that no active product matches any more. */
  warnings?: Record<string, string[]>;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<DiscountListFilters>(DEFAULT_DISCOUNT_FILTERS);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const visible = useMemo(() => filterDiscounts(discounts, filters), [discounts, filters]);

  const [confirming, setConfirming] = useState<AdminDiscount | null>(null);

  /** Turning off asks first; turning back on is one click. */
  function request(discount: AdminDiscount): void {
    if (discount.turnedOff) toggle(discount);
    else setConfirming(discount);
  }

  function toggle(discount: AdminDiscount): void {
    setStatus(null);
    startTransition(async () => {
      const result: DiscountActionResult = await setDiscountTurnedOffAction(
        discount.id,
        discount.version,
        !discount.turnedOff,
      );
      setStatus({ ok: result.success, text: result.message });
      setConfirming(null);
      if (result.success || result.code === "VERSION_CONFLICT") router.refresh();
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="discount-search" className="text-ink-600 block text-xs">
              Search
            </label>
            <Input
              id="discount-search"
              value={filters.search}
              onChange={(event) => setFilters((c) => ({ ...c, search: event.target.value }))}
              placeholder="Name or code"
              className="w-48"
            />
          </div>
          <div>
            <label htmlFor="discount-status" className="text-ink-600 block text-xs">
              Status
            </label>
            <select
              id="discount-status"
              className={SELECT_CLASS}
              value={filters.status}
              onChange={(event) =>
                setFilters((c) => ({
                  ...c,
                  status: event.target.value as DiscountListFilters["status"],
                }))
              }
            >
              <option value="all">All</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="discount-method" className="text-ink-600 block text-xs">
              Method
            </label>
            <select
              id="discount-method"
              className={SELECT_CLASS}
              value={filters.method}
              onChange={(event) =>
                setFilters((c) => ({
                  ...c,
                  method: event.target.value as DiscountListFilters["method"],
                }))
              }
            >
              <option value="all">All</option>
              <option value="code">Discount code</option>
              <option value="automatic">Automatic</option>
            </select>
          </div>
        </div>

        <Link href="/admin/discounts/new" className={buttonVariants()}>
          <PlusIcon aria-hidden="true" />
          Create discount
        </Link>
      </div>

      <div aria-live="polite" className="mt-3 min-h-5 text-sm">
        {status ? (
          <p className={status.ok ? "text-emerald-800" : "text-red-800"}>{status.text}</p>
        ) : null}
      </div>

      {discounts.length === 0 ? (
        <p className="border-ink-200 text-ink-700 mt-4 rounded-lg border bg-white p-6 text-sm">
          There are no discounts yet. Create one to offer a code or an automatic discount.
        </p>
      ) : visible.length === 0 ? (
        <p className="text-ink-700 mt-4 text-sm">No discount matches those filters.</p>
      ) : (
        <div className="border-ink-200 mt-2 overflow-x-auto rounded-lg border bg-white">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <caption className="sr-only">Discounts</caption>
            <thead className="text-ink-600 bg-ink-50 text-xs">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Discount
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Status
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Value
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Used
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Dates
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((discount) => (
                <tr key={discount.id} className="border-ink-100 border-t align-top">
                  <td className="px-3 py-3">
                    <Link
                      href={`/admin/discounts/${discount.id}`}
                      className="text-ink-950 font-medium underline-offset-4 hover:underline"
                    >
                      {discountTitle(discount)}
                    </Link>
                    <p className="text-ink-600 text-xs">
                      {discount.method === "code" ? `Code · ${discount.label}` : "Automatic"} ·{" "}
                      {describeAppliesTo(discount)}
                    </p>
                    {(warnings[discount.id] ?? []).map((warning) => (
                      <p
                        key={warning}
                        role="alert"
                        className="mt-1 text-xs font-medium text-amber-900"
                      >
                        <AlertTriangleIcon aria-hidden="true" className="mr-1 inline size-3.5" />
                        {warning}
                      </p>
                    ))}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium",
                        STATUS_BADGE[discount.status],
                      )}
                    >
                      {STATUS_LABELS[discount.status]}
                    </span>
                  </td>
                  <td className="px-3 py-3">{describeValue(discount)}</td>
                  <td className="px-3 py-3">
                    {discount.useCount}
                    {discount.maxUses !== null ? ` of ${discount.maxUses}` : ""}
                    <p className="text-ink-600 text-xs">
                      {formatCurrencyExact(discount.totalDiscountCents)} given
                    </p>
                  </td>
                  <td className="text-ink-700 px-3 py-3 text-xs">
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
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => request(discount)}
                    >
                      {discount.turnedOff ? "Turn back on" : "Turn off"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TurnOffDiscountDialog
        discount={confirming}
        busy={pending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => confirming && toggle(confirming)}
      />
    </div>
  );
}
