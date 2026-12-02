"use client";

import { useEffect, useMemo } from "react";

import type { CartSummary } from "@/hooks/useCart";
import { useCartCouponCode, useCartHasHydrated, useCartItems } from "@/hooks/useCart";
import type { DiscountLine, PublicAutomaticDiscount } from "@/features/discounts/types";
import {
  evaluateDiscount,
  pickBestApplication,
  publicToDiscount,
} from "@/features/discounts/utils/evaluate";
import {
  cartSignature,
  discountCheckActions,
  useDiscountCheckStore,
} from "@/store/discountCheck.store";

/** Waits for a burst of quantity clicks to settle before asking the server again. */
const RECHECK_DELAY_MS = 300;

export interface CartDiscountView {
  /** The one discount that applies to this cart, or null. */
  applied: {
    source: "code" | "automatic";
    label: string;
    /** The code as promoted, for a code discount. */
    displayCode: string | null;
    amountCents: number;
  } | null;
  /** Subtotal minus the discount, never negative. */
  totalCents: number;
  /** A valid code is in the cart but a better automatic discount is the one applied. */
  codeOutbidBy: string | null;
  /** True while the server is being asked about the stored code. */
  checking: boolean;
  /** Why the last typed code did not apply, in plain words. */
  message: string | null;
}

/**
 * What the cart shows for discounts (D48): the best of the automatic discounts (judged here, from
 * public rules, with the same functions the server uses) and the typed code (judged by the server,
 * so codes stay private). One discount per inquiry; on a tie the code wins. The submit re-judges.
 */
export function useCartDiscount(
  summary: CartSummary,
  automatic: readonly PublicAutomaticDiscount[],
  generatedAt: string,
): CartDiscountView {
  const items = useCartItems();
  const code = useCartCouponCode();
  const hasHydrated = useCartHasHydrated();
  const check = useDiscountCheckStore();
  const signature = cartSignature(items);
  const wantedKey = code ? `${code}|${signature}` : null;

  useEffect(() => {
    if (!hasHydrated || !code || items.length === 0) return;
    if (check.key === wantedKey) return;

    const timer = setTimeout(
      () => void discountCheckActions.revalidate(code, items),
      RECHECK_DELAY_MS,
    );
    return () => clearTimeout(timer);
    // `check.key` is deliberately read once per render: the answer's own key is what we compare.
  }, [hasHydrated, code, items, wantedKey, check.key]);

  return useMemo(() => {
    const subtotalCents = summary.totals.subtotalCents;
    const lines: DiscountLine[] = summary.lines.map((line) => ({
      productId: line.product.id,
      productName: line.product.name,
      strengthMg: line.product.strengthMg,
      quantity: line.quantity,
      unitPriceCents: line.product.priceCents,
      subtotalCents: line.lineTotalCents,
    }));

    const now = new Date(generatedAt);
    const best = pickBestApplication(
      automatic.flatMap((pub) => {
        const result = evaluateDiscount(publicToDiscount(pub), lines, now);
        return result.ok ? [result.application] : [];
      }),
    );

    const checked = code && check.checked ? check.checked : null;
    const codeCents = checked ? Math.min(checked.discountCents, subtotalCents) : 0;

    let applied: CartDiscountView["applied"] = null;
    let codeOutbidBy: string | null = null;

    if (checked && codeCents > 0 && (!best || codeCents >= best.amountCents)) {
      applied = {
        source: "code",
        label: checked.label,
        displayCode: checked.displayCode,
        amountCents: codeCents,
      };
    } else if (best) {
      applied = {
        source: "automatic",
        label: best.discount.label,
        displayCode: null,
        amountCents: best.amountCents,
      };
      if (checked && codeCents > 0) codeOutbidBy = best.discount.label;
    }

    return {
      applied,
      totalCents: subtotalCents - (applied?.amountCents ?? 0),
      codeOutbidBy,
      checking: check.status === "checking",
      message: check.message,
    };
  }, [summary, automatic, generatedAt, code, check.checked, check.status, check.message]);
}
