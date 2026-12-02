import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  items: [] as { productId: string; quantity: number }[],
  code: null as string | null,
  hydrated: true,
}));
vi.mock("@/hooks/useCart", () => ({
  useCartItems: () => state.items,
  useCartCouponCode: () => state.code,
  useCartHasHydrated: () => state.hydrated,
}));

const check = vi.hoisted(() => ({
  state: { status: "idle", key: null, checked: null, message: null } as Record<string, unknown>,
  revalidate: vi.fn(),
}));
vi.mock("@/store/discountCheck.store", () => ({
  useDiscountCheckStore: () => check.state,
  cartSignature: (items: { productId: string; quantity: number }[]) =>
    items.map((i) => `${i.productId}:${i.quantity}`).join(","),
  discountCheckActions: { revalidate: check.revalidate },
}));

import { useCartDiscount } from "@/hooks/useCartDiscount";
import type { PublicAutomaticDiscount } from "@/features/discounts/types";
import { makeProduct } from "@/test/factories";

const pl3 = makeProduct({ id: "p1", name: "PL3", priceCents: 6000, strengthMg: 10 });
const summary = {
  lines: [{ product: pl3, quantity: 2, lineTotalCents: 12_000 }],
  totals: { lineCount: 1, unitCount: 2, subtotalCents: 12_000 },
};

const auto = (over: Partial<PublicAutomaticDiscount> = {}): PublicAutomaticDiscount => ({
  id: "a1",
  kind: "order",
  valueType: "percent",
  value: 10,
  targets: [],
  minSpendCents: null,
  minItems: null,
  startsAt: "2026-12-01T00:00:00.000Z",
  endsAt: null,
  label: "Launch sale",
  ...over,
});

const NOW = "2026-12-10T12:00:00.000Z";

beforeEach(() => {
  vi.clearAllMocks();
  state.items = [{ productId: "p1", quantity: 2 }];
  state.code = null;
  state.hydrated = true;
  check.state = { status: "idle", key: null, checked: null, message: null };
});

describe("useCartDiscount", () => {
  it("applies the best automatic discount by itself", () => {
    const { result } = renderHook(() =>
      useCartDiscount(
        summary,
        [auto({ id: "a1", value: 5 }), auto({ id: "a2", value: 20, label: "Big" })],
        NOW,
      ),
    );

    expect(result.current.applied).toMatchObject({
      source: "automatic",
      label: "Big",
      amountCents: 2400,
    });
    expect(result.current.totalCents).toBe(9600);
  });

  it("applies nothing when there is nothing to apply, and never goes below zero", () => {
    const none = renderHook(() => useCartDiscount(summary, [], NOW));
    expect(none.result.current).toMatchObject({ applied: null, totalCents: 12_000 });

    const full = renderHook(() => useCartDiscount(summary, [auto({ value: 100 })], NOW));
    expect(full.result.current.totalCents).toBe(0);
  });

  it("lets a code the server accepted win when it is worth more, and on a tie", () => {
    state.code = "LAB10";
    check.state = {
      status: "valid",
      key: "LAB10|p1:2",
      checked: { label: "15% off", displayCode: "LAB10", discountCents: 1800 },
      message: null,
    };
    const worth = renderHook(() => useCartDiscount(summary, [auto({ value: 10 })], NOW));
    expect(worth.result.current.applied).toMatchObject({
      source: "code",
      displayCode: "LAB10",
      amountCents: 1800,
    });
    expect(worth.result.current.codeOutbidBy).toBeNull();

    const tie = renderHook(() => useCartDiscount(summary, [auto({ value: 15 })], NOW));
    expect(tie.result.current.applied?.source).toBe("code");
  });

  it("says an automatic discount beat the code when it is worth more", () => {
    state.code = "LAB10";
    check.state = {
      status: "valid",
      key: "LAB10|p1:2",
      checked: { label: "5% off", displayCode: "LAB10", discountCents: 600 },
      message: null,
    };
    const { result } = renderHook(() =>
      useCartDiscount(summary, [auto({ value: 20, label: "Big" })], NOW),
    );

    expect(result.current.applied).toMatchObject({ source: "automatic", label: "Big" });
    expect(result.current.codeOutbidBy).toBe("Big");
  });

  it("never lets a stale code amount exceed the subtotal", () => {
    state.code = "LAB10";
    check.state = {
      status: "valid",
      key: "LAB10|p1:9",
      checked: { label: "Fixed", displayCode: "LAB10", discountCents: 99_999 },
      message: null,
    };
    const { result } = renderHook(() => useCartDiscount(summary, [], NOW));
    expect(result.current.totalCents).toBe(0);
  });

  it("applies only an automatic products discount to the products it covers", () => {
    const { result } = renderHook(() =>
      useCartDiscount(
        summary,
        [
          auto({
            kind: "products",
            targets: [{ productName: "BPC-157", productId: null, strengthMg: null }],
          }),
        ],
        NOW,
      ),
    );
    expect(result.current.applied).toBeNull();
  });

  it("re-asks the server about a stored code once the cart changed", () => {
    vi.useFakeTimers();
    state.code = "LAB10";
    renderHook(() => useCartDiscount(summary, [], NOW));
    vi.advanceTimersByTime(400);
    expect(check.revalidate).toHaveBeenCalledWith("LAB10", state.items);
    vi.useRealTimers();
  });

  it("does not ask before the cart has loaded, or when the answer is already for this cart", () => {
    vi.useFakeTimers();
    state.code = "LAB10";
    state.hydrated = false;
    renderHook(() => useCartDiscount(summary, [], NOW));
    vi.advanceTimersByTime(400);
    expect(check.revalidate).not.toHaveBeenCalled();

    state.hydrated = true;
    check.state = { status: "valid", key: "LAB10|p1:2", checked: null, message: null };
    renderHook(() => useCartDiscount(summary, [], NOW));
    vi.advanceTimersByTime(400);
    expect(check.revalidate).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
