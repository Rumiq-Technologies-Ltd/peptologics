"use client";

import { useState } from "react";
import { CheckCircle2Icon, Loader2Icon, SparklesIcon, TagIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CartItem } from "@/features/cart/types/cart";
import { cartActions, useCartCouponCode } from "@/hooks/useCart";
import type { CartDiscountView } from "@/hooks/useCartDiscount";
import { discountCheckActions } from "@/store/discountCheck.store";
import { formatCurrencyExact } from "@/utils/formatCurrency";
import { cn } from "@/utils/cn";

/**
 * The discount entry field and the line that says which discount applies (D48).
 *
 * A typed code is asked of the server on Apply, never on every keystroke: live validation would
 * tell the visitor their code is invalid three characters into typing it. Codes are private, so
 * the browser holds none; the server answers with what the code is worth on this cart.
 *
 * A rejected code stays in the input, so a pasted code is not lost and the reason can be read.
 * Only one discount applies to an inquiry: when an automatic discount is worth more than a valid
 * code, the visitor is told which one was applied.
 */
export interface CouponFieldProps {
  items: readonly CartItem[];
  discount: CartDiscountView;
  className?: string;
}

export function CouponField({ items, discount, className }: CouponFieldProps) {
  const storedCode = useCartCouponCode();
  const [draft, setDraft] = useState("");
  const [applying, setApplying] = useState(false);

  async function handleApply(): Promise<void> {
    setApplying(true);
    const applied = await discountCheckActions.apply(draft, items);
    setApplying(false);
    if (applied) setDraft("");
  }

  function handleRemove(): void {
    cartActions.setCouponCode(null);
    discountCheckActions.clear();
    setDraft("");
  }

  const applied = discount.applied;
  const codeApplied = applied?.source === "code";

  return (
    <div className={className}>
      {applied?.source === "automatic" ? (
        <div className="border-success/30 bg-success-bg mb-3 flex items-start gap-3 rounded-lg border p-3">
          <SparklesIcon className="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-ink-950 text-sm font-semibold">{applied.label}</p>
            <p className="text-success text-sm font-medium tabular-nums">
              −{formatCurrencyExact(applied.amountCents)} applied automatically
            </p>
            {discount.codeOutbidBy ? (
              <p role="status" className="text-ink-700 mt-1 text-xs">
                Your code is valid, but this discount is worth more. Only one discount applies to an
                inquiry.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {codeApplied && applied ? (
        <div className="border-success/30 bg-success-bg flex items-center gap-3 rounded-lg border p-3">
          <CheckCircle2Icon className="text-success size-4 shrink-0" aria-hidden="true" />

          <div className="min-w-0 flex-1">
            <p className="text-ink-950 text-sm font-semibold">
              {/* The promoted form, so a referral code reads the way it was given out. */}
              {applied.displayCode}
              <span className="text-ink-600 ml-2 font-normal">{applied.label}</span>
            </p>
            <p className="text-success text-sm font-medium tabular-nums">
              −{formatCurrencyExact(applied.amountCents)} applied
            </p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRemove}
            aria-label={`Remove coupon ${applied.displayCode ?? ""}`}
            className="shrink-0"
          >
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      ) : storedCode && discount.checking ? (
        <p role="status" className="text-ink-600 flex items-center gap-2 text-sm">
          <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
          Checking your code…
        </p>
      ) : (
        <>
          <label htmlFor="coupon-code" className="text-ink-700 flex items-center gap-2 text-sm">
            <TagIcon className="text-ink-500 size-4" aria-hidden="true" />
            Have a coupon code?
          </label>

          <div className="mt-2 flex gap-2">
            <Input
              id="coupon-code"
              name="couponCode"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              /*
               * Enter applies the coupon instead of submitting the inquiry. This field sits
               * inside the checkout page beside the form; without this, someone pressing
               * Enter after typing a code would send the whole inquiry without it.
               */
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                void handleApply();
              }}
              placeholder="Enter code"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={discount.message ? true : undefined}
              aria-describedby={discount.message ? "coupon-error" : undefined}
              className="font-mono uppercase"
            />

            <Button
              type="button"
              variant="outline"
              onClick={() => void handleApply()}
              disabled={draft.trim().length === 0 || applying}
            >
              {applying ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
              Apply
            </Button>
          </div>

          {discount.message ? (
            <p id="coupon-error" role="status" className={cn("text-danger mt-2 text-sm")}>
              {discount.message}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
