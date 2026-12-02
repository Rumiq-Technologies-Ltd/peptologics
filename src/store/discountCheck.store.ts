"use client";

import { create } from "zustand";

import type { CartItem } from "@/features/cart/types/cart";
import { normalizeCouponCode } from "@/features/discounts/utils/code";
import { cartActions } from "@/store/cart.store";

/**
 * The cart's view of a typed discount code (D48). Not persisted: the code itself lives in the
 * cart store, and what it is worth is asked of the server (`POST /api/discounts/check`) so codes
 * never ship in the page. The server's answer here is a preview; the submit judges again.
 *
 * One request counter guards against an old answer landing after a newer question.
 */

export interface CheckedCode {
  label: string;
  displayCode: string;
  discountCents: number;
}

export type DiscountCheckStatus = "idle" | "checking" | "valid" | "error";

interface DiscountCheckState {
  status: DiscountCheckStatus;
  /** `<code>|<cart signature>` the `checked` answer belongs to. */
  key: string | null;
  checked: CheckedCode | null;
  /** Why the last typed code was not applied, in plain words. Cleared by the next attempt. */
  message: string | null;
}

export const useDiscountCheckStore = create<DiscountCheckState>(() => ({
  status: "idle",
  key: null,
  checked: null,
  message: null,
}));

const RATE_LIMITED_MESSAGE = "Too many attempts. Please wait a few minutes and try again.";
const NETWORK_MESSAGE = "We could not check that code. Please try again.";

let latest = 0;

export function cartSignature(items: readonly CartItem[]): string {
  return items.map((item) => `${item.productId}:${item.quantity}`).join(",");
}

type Outcome =
  | { kind: "valid"; checked: CheckedCode }
  | { kind: "invalid"; message: string }
  | { kind: "error"; message: string };

async function ask(code: string, items: readonly CartItem[]): Promise<Outcome> {
  try {
    const response = await fetch("/api/discounts/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code,
        items: items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
      }),
    });

    if (response.status === 429) return { kind: "error", message: RATE_LIMITED_MESSAGE };

    const body = (await response.json()) as {
      success: boolean;
      message?: string;
      data?: {
        valid: boolean;
        label?: string;
        displayCode?: string;
        discountCents?: number;
        message?: string;
      };
    };

    if (body.success && body.data?.valid) {
      return {
        kind: "valid",
        checked: {
          label: body.data.label ?? "",
          displayCode: body.data.displayCode ?? code,
          discountCents: body.data.discountCents ?? 0,
        },
      };
    }

    const message = body.data?.message ?? body.message;
    return body.success && message
      ? { kind: "invalid", message }
      : { kind: "error", message: NETWORK_MESSAGE };
  } catch {
    return { kind: "error", message: NETWORK_MESSAGE };
  }
}

export const discountCheckActions = {
  /** Checks a code the visitor typed; stores it in the cart only if it is worth something. */
  async apply(raw: string, items: readonly CartItem[]): Promise<boolean> {
    const code = normalizeCouponCode(raw);
    if (code.length === 0 || items.length === 0) return false;

    const ticket = ++latest;
    useDiscountCheckStore.setState({ status: "checking", message: null });

    const outcome = await ask(code, items);
    if (ticket !== latest) return false;

    if (outcome.kind === "valid") {
      cartActions.setCouponCode(code);
      useDiscountCheckStore.setState({
        status: "valid",
        key: `${code}|${cartSignature(items)}`,
        checked: outcome.checked,
        message: null,
      });
      return true;
    }

    useDiscountCheckStore.setState({ status: "idle", checked: null, message: outcome.message });
    return false;
  },

  /** Re-asks about the code already in the cart, after the cart or the page changed. */
  async revalidate(code: string, items: readonly CartItem[]): Promise<void> {
    const ticket = ++latest;
    useDiscountCheckStore.setState({ status: "checking" });

    const outcome = await ask(code, items);
    if (ticket !== latest) return;

    if (outcome.kind === "valid") {
      useDiscountCheckStore.setState({
        status: "valid",
        key: `${code}|${cartSignature(items)}`,
        checked: outcome.checked,
        message: null,
      });
      return;
    }

    if (outcome.kind === "invalid") {
      // The code stopped being worth anything on this cart (expired, minimum no longer met).
      cartActions.setCouponCode(null);
      useDiscountCheckStore.setState({
        status: "idle",
        checked: null,
        key: null,
        message: outcome.message,
      });
      return;
    }

    // Could not ask: keep the code. The submit judges it.
    useDiscountCheckStore.setState({ status: "error", message: outcome.message });
  },

  clear(): void {
    latest += 1;
    useDiscountCheckStore.setState({ status: "idle", key: null, checked: null, message: null });
  },
};
