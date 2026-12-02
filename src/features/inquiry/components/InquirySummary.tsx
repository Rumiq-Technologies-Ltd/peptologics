"use client";

import Link from "next/link";

import { Skeleton } from "@/components/ui/skeleton";
import { MESSAGES } from "@/constants/messages";
import { ROUTES } from "@/constants/routes";
import { CartLineList } from "@/features/cart/components/CartLineList";
import { CouponField } from "@/features/cart/components/CouponField";
import { useCartHasHydrated, useCartItems, useCartSummary } from "@/hooks/useCart";
import { useCartDiscount } from "@/hooks/useCartDiscount";
import type { PublicAutomaticDiscount } from "@/features/discounts/types";
import type { Product } from "@/features/products/types/product";
import { formatCurrencyExact } from "@/utils/formatCurrency";
import { cn } from "@/utils/cn";

/**
 * What the visitor is about to ask for, shown beside the form.
 *
 * Quantities stay editable here on purpose. Discovering you wanted two vials while
 * filling in an address should not mean navigating away and losing the form's
 * contents — and `CartLineList` already provides exactly the controls needed, so
 * reusing it costs nothing.
 *
 * The subtotal is labelled an estimate everywhere it appears, including here. Nothing
 * on this panel is sent to the server: the request carries product IDs and quantities
 * only (ADR-005).
 */
export interface InquirySummaryProps {
  catalog: readonly Product[];
  /** Active automatic discounts (rules only) and when they were read, from the page's server read. */
  automatic: readonly PublicAutomaticDiscount[];
  generatedAt: string;
}

export function InquirySummary({ catalog, automatic, generatedAt }: InquirySummaryProps) {
  const summary = useCartSummary(catalog);
  const { lines, totals } = summary;
  const discount = useCartDiscount(summary, automatic, generatedAt);
  const items = useCartItems();
  const hasHydrated = useCartHasHydrated();

  return (
    <aside
      aria-labelledby="inquiry-summary-heading"
      className="border-ink-200 shadow-panel h-fit rounded-xl border bg-white p-5 lg:sticky lg:top-8"
    >
      <h2 id="inquiry-summary-heading" className="text-ink-950 font-semibold">
        Your inquiry
      </h2>

      {!hasHydrated ? (
        // The list lives in localStorage, which cannot be read until after hydration.
        // That is the only wait on this page, and it is client-side (ADR-017).
        <div className="mt-5 space-y-3" aria-hidden="true">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : lines.length === 0 ? (
        <div className="mt-4">
          <p className="text-ink-700 text-sm font-medium">{MESSAGES.cart.empty}</p>
          <p className="text-ink-600 mt-1 text-sm">{MESSAGES.cart.emptyDetail}</p>
          <Link
            href={ROUTES.products}
            className="text-brand-600 mt-3 inline-block text-sm font-medium underline underline-offset-2"
          >
            Browse the catalog
          </Link>
        </div>
      ) : (
        <>
          <CartLineList lines={lines} className="mt-2" />

          <div className="border-ink-200 mt-4 border-t pt-4">
            <CouponField items={items} discount={discount} className="mb-4" />

            <div className="flex items-baseline justify-between gap-4">
              <span className="text-ink-700 text-sm font-medium">
                Estimated subtotal
                <span className="text-ink-500 ml-1 font-normal">
                  ({totals.unitCount} {totals.unitCount === 1 ? "vial" : "vials"})
                </span>
              </span>
              <span
                className={cn(
                  "font-mono tabular-nums",
                  // Demoted to a plain figure once a discount exists: the total below
                  // is the number that matters, and two bold figures compete.
                  discount.applied ? "text-ink-700 text-sm" : "text-ink-950 text-lg font-bold",
                )}
              >
                {formatCurrencyExact(totals.subtotalCents)}
              </span>
            </div>

            {discount.applied ? (
              <>
                <div className="mt-2 flex items-baseline justify-between gap-4">
                  <span className="text-success text-sm font-medium">
                    Discount
                    <span className="ml-1 font-mono font-normal">
                      ({discount.applied.displayCode ?? discount.applied.label})
                    </span>
                  </span>
                  <span className="text-success font-mono text-sm font-semibold tabular-nums">
                    −{formatCurrencyExact(discount.applied.amountCents)}
                  </span>
                </div>

                <div className="border-ink-200 mt-3 flex items-baseline justify-between gap-4 border-t pt-3">
                  <span className="text-ink-950 text-sm font-semibold">Estimated total</span>
                  <span className="text-ink-950 font-mono text-lg font-bold tabular-nums">
                    {formatCurrencyExact(discount.totalCents)}
                  </span>
                </div>
              </>
            ) : null}

            <p className="text-ink-600 mt-2 text-xs">{MESSAGES.cart.estimateNotice}</p>
          </div>
        </>
      )}
    </aside>
  );
}
