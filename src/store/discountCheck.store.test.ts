import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCartStore } from "@/store/cart.store";
import { discountCheckActions, useDiscountCheckStore } from "@/store/discountCheck.store";

const ITEMS = [{ productId: "p1", quantity: 2 }];

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

const VALID = {
  success: true,
  message: "Code applied.",
  data: { valid: true, label: "10% off your order", displayCode: "LAB10", discountCents: 1200 },
};

beforeEach(() => {
  useCartStore.setState({ items: ITEMS, couponCode: null });
  discountCheckActions.clear();
});

afterEach(() => vi.unstubAllGlobals());

describe("applying a typed code", () => {
  it("asks the server with ids and quantities only, then stores the code and what it is worth", async () => {
    const fetchMock = vi.fn(async () => reply(200, VALID));
    vi.stubGlobal("fetch", fetchMock);

    const applied = await discountCheckActions.apply(" lab10 ", ITEMS);

    expect(applied).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/discounts/check");
    expect(JSON.parse(String(init.body))).toEqual({
      code: "LAB10",
      items: [{ productId: "p1", quantity: 2 }],
    });
    expect(useCartStore.getState().couponCode).toBe("LAB10");
    expect(useDiscountCheckStore.getState()).toMatchObject({
      status: "valid",
      checked: { displayCode: "LAB10", discountCents: 1200 },
      message: null,
    });
  });

  it("keeps a rejected code out of the cart and shows the server's reason", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        reply(200, {
          success: true,
          message: "x",
          data: { valid: false, message: "That code is not valid." },
        }),
      ),
    );

    expect(await discountCheckActions.apply("NOPE", ITEMS)).toBe(false);

    expect(useCartStore.getState().couponCode).toBeNull();
    expect(useDiscountCheckStore.getState().message).toBe("That code is not valid.");
  });

  it("shows the minimum in words when that is the reason", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        reply(200, {
          success: true,
          message: "x",
          data: { valid: false, message: "This code needs at least 3 items." },
        }),
      ),
    );

    await discountCheckActions.apply("LAB10", ITEMS);

    expect(useDiscountCheckStore.getState().message).toBe("This code needs at least 3 items.");
  });

  it("explains a rate limit and a network failure without storing anything", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply(429, { success: false, message: "slow down" })),
    );
    await discountCheckActions.apply("LAB10", ITEMS);
    expect(useDiscountCheckStore.getState().message).toMatch(/Too many attempts/);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("offline"))),
    );
    await discountCheckActions.apply("LAB10", ITEMS);
    expect(useDiscountCheckStore.getState().message).toMatch(/could not check/);
    expect(useCartStore.getState().couponCode).toBeNull();
  });

  it("ignores an empty code or an empty cart without asking", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await discountCheckActions.apply("   ", ITEMS)).toBe(false);
    expect(await discountCheckActions.apply("LAB10", [])).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("re-checking the stored code", () => {
  it("updates the amount after the cart changes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply(200, VALID)),
    );
    useCartStore.setState({ couponCode: "LAB10" });

    await discountCheckActions.revalidate("LAB10", ITEMS);

    expect(useDiscountCheckStore.getState()).toMatchObject({
      status: "valid",
      key: "LAB10|p1:2",
      checked: { discountCents: 1200 },
    });
  });

  it("drops a stored code that stopped being valid and says why", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        reply(200, {
          success: true,
          message: "x",
          data: { valid: false, message: "That code is not valid." },
        }),
      ),
    );
    useCartStore.setState({ couponCode: "OLD" });

    await discountCheckActions.revalidate("OLD", ITEMS);

    expect(useCartStore.getState().couponCode).toBeNull();
    expect(useDiscountCheckStore.getState().message).toBe("That code is not valid.");
  });

  it("keeps the code when the server could not be asked, leaving the submit to judge", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("offline"))),
    );
    useCartStore.setState({ couponCode: "LAB10" });

    await discountCheckActions.revalidate("LAB10", ITEMS);

    expect(useCartStore.getState().couponCode).toBe("LAB10");
    expect(useDiscountCheckStore.getState().status).toBe("error");
  });

  it("ignores an old answer that arrives after a newer question", async () => {
    let releaseFirst: (response: Response) => void = () => undefined;
    const first = new Promise<Response>((resolve) => {
      releaseFirst = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementationOnce(() => first)
        .mockImplementationOnce(async () =>
          reply(200, { ...VALID, data: { ...VALID.data, discountCents: 600 } }),
        ),
    );

    const stale = discountCheckActions.revalidate("LAB10", ITEMS);
    await discountCheckActions.revalidate("LAB10", [{ productId: "p1", quantity: 1 }]);
    releaseFirst(reply(200, VALID));
    await stale;

    expect(useDiscountCheckStore.getState().checked?.discountCents).toBe(600);
  });
});
