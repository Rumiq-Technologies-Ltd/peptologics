import { beforeEach, describe, expect, it, vi } from "vitest";

import { MIN_FORM_DWELL_SECONDS } from "@/constants/business";
import { createInquiryService } from "@/features/inquiry/services/inquiry.service";
import { createDiscountService } from "@/features/discounts/services/discount.service";
import {
  FakeDiscountRepository,
  makeDiscountItem,
} from "@/features/discounts/services/discount.fixtures";
import {
  LEGACY_DISCOUNTS,
  buildLegacyDiscountItems,
} from "@/features/discounts/seed/legacyDiscounts";
import type { OrderRepository } from "@/features/inquiry/services/order.repository";
import type { RateLimitService } from "@/features/inquiry/services/rate-limit.service";
import type { CreateInquiryPayload } from "@/features/inquiry/types/inquiry";
import type { ProductRepository } from "@/features/products/services/product.repository";
import type { Product } from "@/features/products/types/product";
import type { InquiryInput } from "@/lib/validations/inquiry.schema";
import type { NotificationService } from "@/services/notification.service";
import { makeCustomer, makeProduct } from "@/test/factories";

/**
 * The inquiry submission flow.
 *
 * Every dependency is injected, so this exercises the real service against fakes with
 * no database, no network and no mocked module resolution — which is the whole reason
 * the composition root exists.
 *
 * The order of the checks is itself behaviour worth pinning: a bot must not reach the
 * rate limiter, and the rate limiter must not reach the catalog.
 */

/** The real hash needs the server env; a stable stand-in keeps this test about the flow. */
vi.mock("@/features/discounts/services/customerHash", () => ({
  hashCustomerEmail: (email: string) => `hash:${email.toLowerCase()}`,
}));

vi.mock("@/features/customers/services/customerIdentity", () => ({
  hashCustomerIdentity: (email: string) => `customer:${email.toLowerCase()}`,
}));

const pl3 = makeProduct({ name: "PL3", priceCents: 6000, strengthMg: 10 });

/** Comfortably past the dwell check: a person spent this long on the form. */
const DWELL_PASSING_MS = (MIN_FORM_DWELL_SECONDS + 5) * 1000;

function makeInput(overrides: Partial<InquiryInput> = {}): InquiryInput {
  return {
    customer: makeCustomer() as InquiryInput["customer"],
    items: [{ productId: pl3.id, quantity: 2 }],
    formElapsedMs: DWELL_PASSING_MS,
    // Present and undefined rather than absent: the schema output type has this key,
    // so omitting it would make the fixture a different shape from a real payload.
    couponCode: undefined,
    ...overrides,
  };
}

interface Harness {
  service: ReturnType<typeof createInquiryService>;
  create: ReturnType<typeof vi.fn>;
  dispatch: ReturnType<typeof vi.fn>;
  checkInquiry: ReturnType<typeof vi.fn>;
  findByIds: ReturnType<typeof vi.fn>;
}

/** A repository holding the seven migrated codes, exactly as the seed script writes them. */
function legacyRepository(): FakeDiscountRepository {
  const built = LEGACY_DISCOUNTS.map((legacy) =>
    buildLegacyDiscountItems(legacy, "2026-12-01T00:00:00.000Z"),
  );
  return new FakeDiscountRepository(
    built.map((entry) => entry.discount),
    Object.fromEntries(LEGACY_DISCOUNTS.map((legacy) => [legacy.code, legacy.id])),
  );
}

function makeHarness(
  options: {
    catalog?: Product[];
    created?: boolean;
    discounts?: FakeDiscountRepository;
    discountDropped?: boolean;
    pause?: { active: boolean; message: string };
  } = {},
): Harness {
  const catalog = options.catalog ?? [pl3];

  const findByIds = vi.fn(async (ids: readonly string[]) =>
    catalog.filter((product) => ids.includes(product.id)),
  );

  const create = vi.fn(async () => ({
    orderId: "order-1",
    orderNumber: "PL-001000",
    created: options.created ?? true,
    discountDropped: options.discountDropped,
  }));

  const checkInquiry = vi.fn(async () => ({
    allowed: true,
    hitCount: 1,
    limit: 5,
    retryAfterSeconds: 900,
  }));

  const dispatch = vi.fn(async () => []);

  const service = createInquiryService({
    orders: { create } as unknown as OrderRepository,
    products: { findByIds } as unknown as ProductRepository,
    rateLimit: { checkInquiry } as unknown as RateLimitService,
    notifications: { dispatch } as unknown as NotificationService,
    discounts: createDiscountService({ repository: options.discounts ?? legacyRepository() }),
    getPause: options.pause
      ? async () => options.pause as { active: boolean; message: string }
      : undefined,
  });

  return { service, create, dispatch, checkInquiry, findByIds };
}

const context = { idempotencyKey: "11111111-2222-4333-8444-555555555555", clientKey: "hashed-ip" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("price authority", () => {
  it("prices every line from the catalog and computes the subtotal server-side", async () => {
    const { service, create } = makeHarness();

    const result = await service.submit(makeInput(), context);

    expect(result.success).toBe(true);

    const payload = create.mock.calls[0]?.[0] as CreateInquiryPayload;
    expect(payload.subtotalCents).toBe(12_000);
    expect(payload.items[0]).toMatchObject({
      unitPriceCents: 6000,
      subtotalCents: 12_000,
      quantity: 2,
    });
  });

  it("snapshots the product name, slug and strength onto the line", async () => {
    const { service, create } = makeHarness();

    await service.submit(makeInput(), context);

    const payload = create.mock.calls[0]?.[0] as CreateInquiryPayload;
    expect(payload.items[0]).toMatchObject({
      productName: "PL3",
      productSlug: pl3.slug,
      strengthMg: 10,
    });
  });

  it("refuses the whole inquiry when a product is unavailable, rather than trimming it", async () => {
    const { service, create } = makeHarness();

    const result = await service.submit(
      makeInput({
        items: [
          { productId: pl3.id, quantity: 1 },
          { productId: "99999999-9999-4999-8999-999999999999", quantity: 1 },
        ],
      }),
      context,
    );

    expect(result.success).toBe(false);
    expect(result.success === false && result.code).toBe("PRODUCT_UNAVAILABLE");
    expect(create).not.toHaveBeenCalled();
  });
});

describe("spam suppression", () => {
  it.each([
    ["a filled honeypot", { honeypot: "https://spam.example" }],
    ["an instant submission", { formElapsedMs: 0 }],
    ["a dwell just under the minimum", { formElapsedMs: MIN_FORM_DWELL_SECONDS * 1000 - 1 }],
    ["a missing dwell measurement", { formElapsedMs: undefined }],
  ])("answers %s with an ordinary success and persists nothing", async (_label, overrides) => {
    const { service, create, dispatch, checkInquiry } = makeHarness();

    const result = await service.submit(makeInput(overrides as Partial<InquiryInput>), context);

    // Indistinguishable from a real success over the wire (ADR-021).
    expect(result.success).toBe(true);
    expect(result.success && result.data).toEqual({ orderNumber: null, created: false });

    expect(create).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    // A bot must not even cost us a counter increment.
    expect(checkInquiry).not.toHaveBeenCalled();
  });

  it("lets an ordinary submission through", async () => {
    const { service, create } = makeHarness();

    const result = await service.submit(makeInput({ honeypot: "" }), context);

    expect(result.success && result.data.orderNumber).toBe("PL-001000");
    expect(create).toHaveBeenCalledOnce();
  });

  it("never drops a real lead because the device clock is wrong (ADR-028)", async () => {
    // The old check compared a timestamp with this server's clock, so a device running
    // minutes ahead looked like an instant post and its lead vanished. The dwell is now
    // an elapsed time, so the clock is irrelevant. Pin it with a clock far in the future.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2040-01-01T00:00:00Z"));

    try {
      const { service, create } = makeHarness();

      const result = await service.submit(makeInput({ formElapsedMs: 30_000 }), context);

      expect(result.success && result.data.orderNumber).toBe("PL-001000");
      expect(create).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("rate limiting", () => {
  it("returns RATE_LIMITED with the retry window and never reaches the catalog", async () => {
    const { service, checkInquiry, findByIds, create } = makeHarness();
    checkInquiry.mockResolvedValueOnce({
      allowed: false,
      hitCount: 6,
      limit: 5,
      retryAfterSeconds: 88,
    });

    const result = await service.submit(makeInput(), context);

    expect(result.success).toBe(false);
    expect(result.success === false && result.code).toBe("RATE_LIMITED");
    expect(result.success === false && result.retryAfterSeconds).toBe(88);
    expect(findByIds).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("idempotent replay", () => {
  it("returns the original order and does not notify a second time", async () => {
    const { service, dispatch } = makeHarness({ created: false });

    const result = await service.submit(makeInput(), context);

    expect(result.success && result.data).toEqual({ orderNumber: "PL-001000", created: false });
    // The operator must not receive the same lead twice.
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("passes the caller's idempotency key straight through to the write", async () => {
    const { service, create } = makeHarness();

    await service.submit(makeInput(), context);

    const payload = create.mock.calls[0]?.[0] as CreateInquiryPayload;
    expect(payload.idempotencyKey).toBe(context.idempotencyKey);
  });
});

describe("failure handling", () => {
  it("maps a repository throw onto PERSISTENCE_FAILED with a safe message", async () => {
    const { service, create, dispatch } = makeHarness();
    create.mockRejectedValueOnce(new Error('relation "orders" does not exist'));

    const result = await service.submit(makeInput(), context);

    expect(result.success).toBe(false);
    expect(result.success === false && result.code).toBe("PERSISTENCE_FAILED");
    // The Postgres detail must not survive into anything a customer could read.
    expect(result.success === false && result.message).not.toContain("relation");
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("maps a catalog read failure onto UNEXPECTED without persisting", async () => {
    const { service, findByIds, create } = makeHarness();
    findByIds.mockRejectedValueOnce(new Error("connection reset"));

    const result = await service.submit(makeInput(), context);

    expect(result.success === false && result.code).toBe("UNEXPECTED");
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects an empty selection even though the schema also guards it", async () => {
    const { service } = makeHarness();

    const result = await service.submit(makeInput({ items: [] }), context);

    expect(result.success === false && result.code).toBe("EMPTY_SELECTION");
  });
});

describe("notification isolation", () => {
  it("still reports success when dispatch reports every channel failed", async () => {
    const { service, dispatch } = makeHarness();
    dispatch.mockResolvedValueOnce([
      { channel: "email", status: "failed", attempts: 3, errorMessage: "Email provider 500" },
    ]);

    const result = await service.submit(makeInput(), context);

    // The order is committed before dispatch. A dead provider must never lose a lead.
    expect(result.success).toBe(true);
    expect(result.success && result.data.orderNumber).toBe("PL-001000");
  });

  it("dispatches after the write, with the server-priced lines", async () => {
    const { service, dispatch } = makeHarness();

    await service.submit(makeInput(), context);

    expect(dispatch).toHaveBeenCalledOnce();
    expect(dispatch.mock.calls[0]?.[0]).toMatchObject({
      orderId: "order-1",
      orderNumber: "PL-001000",
      subtotalCents: 12_000,
    });
  });
});

/**
 * Coupons, from the service's point of view.
 *
 * The property under test is the same one that governs prices: the request carries a
 * claim, the server decides what it is worth. A payload cannot express an amount, so
 * these check that the amount stored is the one the server derived.
 */
describe("coupons", () => {
  it("applies a known code against the server's own subtotal", async () => {
    const { service, create } = makeHarness();

    await service.submit(makeInput({ couponCode: "RESEARCH2026" }), context);

    // Two vials at $60: $120 subtotal, 15% is $18.
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      subtotalCents: 12_000,
      couponCode: "RESEARCH2026",
      discountCents: 1_800,
    });
  });

  it("accepts the code however it was typed", async () => {
    const { service, create } = makeHarness();

    await service.submit(makeInput({ couponCode: "  research2026 " }), context);

    expect(create.mock.calls[0]?.[0]).toMatchObject({
      couponCode: "RESEARCH2026",
      discountCents: 1_800,
    });
  });

  it("stores no coupon and no discount for an unrecognised code", async () => {
    const { service, create } = makeHarness();

    const result = await service.submit(makeInput({ couponCode: "NOTACODE" }), context);

    // Still a success: a mistyped code must not reject a filled-in inquiry.
    expect(result.success).toBe(true);
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      couponCode: undefined,
      discountCents: 0,
    });
  });

  it("records a zero discount when no code was entered at all", async () => {
    const { service, create } = makeHarness();

    await service.submit(makeInput(), context);

    expect(create.mock.calls[0]?.[0]).toMatchObject({
      couponCode: undefined,
      discountCents: 0,
    });
  });

  it("tells the notification the discounted total, not just the subtotal", async () => {
    const { service, dispatch } = makeHarness();

    await service.submit(makeInput({ couponCode: "RESEARCH2026" }), context);

    expect(dispatch.mock.calls[0]?.[0]).toMatchObject({
      subtotalCents: 12_000,
      discountCents: 1_800,
      totalCents: 10_200,
    });
  });
});

/**
 * The discount snapshot and what the visitor is told (D48). The server judges; when the write
 * has to drop the discount the inquiry still goes through, without it, and says so.
 */
describe("discounts", () => {
  const autoRepo = (extra: Record<string, unknown> = {}) =>
    new FakeDiscountRepository([
      makeDiscountItem({ id: "a1", value: 10, label: "Launch sale", ...extra }),
    ]);

  it("snapshots the discount on the order, with lines that add up to the amount", async () => {
    const { service, create } = makeHarness();

    const result = await service.submit(makeInput({ couponCode: "RESEARCH2026" }), context);

    const payload = create.mock.calls[0]?.[0] as CreateInquiryPayload;
    expect(payload.discount).toMatchObject({
      method: "code",
      code: "RESEARCH2026",
      label: "15% off your order",
      amountCents: 1_800,
    });
    expect(Object.values(payload.discount?.lineDiscounts ?? {}).reduce((a, b) => a + b, 0)).toBe(
      payload.discountCents,
    );
    expect(result).toMatchObject({
      success: true,
      data: { discount: { label: "15% off your order", amountCents: 1_800 }, discountNotice: null },
    });
  });

  it("applies an automatic discount with no code typed", async () => {
    const { service, create, dispatch } = makeHarness({ discounts: autoRepo() });

    await service.submit(makeInput(), context);

    expect(create.mock.calls[0]?.[0]).toMatchObject({
      couponCode: undefined,
      discountCents: 1_200,
      discount: { method: "automatic", label: "Launch sale" },
    });
    expect(dispatch.mock.calls[0]?.[0]).toMatchObject({
      discountLabel: "Launch sale",
      totalCents: 10_800,
    });
  });

  it("passes the customer's hash only for a once-per-customer discount", async () => {
    const once = makeHarness({ discounts: autoRepo({ once_per_customer: true }) });
    await once.service.submit(makeInput(), context);
    expect((once.create.mock.calls[0]?.[0] as CreateInquiryPayload).discountCustomerHash).toMatch(
      /^hash:/,
    );

    const plain = makeHarness({ discounts: autoRepo() });
    await plain.service.submit(makeInput(), context);
    expect(
      (plain.create.mock.calls[0]?.[0] as CreateInquiryPayload).discountCustomerHash,
    ).toBeUndefined();
  });

  it("still sends the inquiry, without the discount, when the write dropped it", async () => {
    const { service, dispatch } = makeHarness({ discountDropped: true });

    const result = await service.submit(makeInput({ couponCode: "RESEARCH2026" }), context);

    expect(result).toMatchObject({
      success: true,
      data: { discount: null, discountNotice: "dropped" },
    });
    expect(dispatch.mock.calls[0]?.[0]).toMatchObject({
      discountCents: 0,
      totalCents: 12_000,
      discountLabel: undefined,
    });
  });

  it("goes through with a plain notice for a code that is no longer valid", async () => {
    const { service, create } = makeHarness({
      discounts: new FakeDiscountRepository(
        [makeDiscountItem({ id: "c1", method: "code", code: "LAB10", turned_off: true })],
        { LAB10: "c1" },
      ),
    });

    const result = await service.submit(makeInput({ couponCode: "LAB10" }), context);

    expect(create.mock.calls[0]?.[0]).toMatchObject({ discountCents: 0, discount: undefined });
    expect(result).toMatchObject({ success: true, data: { discountNotice: "code_invalid" } });
  });

  it("does not lose the inquiry when discounts cannot be read", async () => {
    const repo = autoRepo();
    repo.listItems = async () => {
      throw new Error("down");
    };
    const { service, create } = makeHarness({ discounts: repo });

    const result = await service.submit(makeInput({ couponCode: "LAB10" }), context);

    expect(result.success).toBe(true);
    expect(create.mock.calls[0]?.[0]).toMatchObject({ discountCents: 0 });
    expect(result).toMatchObject({ data: { discountNotice: "unchecked" } });
  });
});

describe("paused inquiries (D50)", () => {
  const paused = { active: true, message: "We are closed until 5 January." };

  it("refuses on the server with the owner's message, and saves, prices and sends nothing", async () => {
    const { service, create, dispatch, checkInquiry, findByIds } = makeHarness({ pause: paused });

    const result = await service.submit(makeInput(), context);

    expect(result).toMatchObject({
      success: false,
      code: "INQUIRIES_PAUSED",
      message: "We are closed until 5 January.",
    });
    expect(create).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(findByIds).not.toHaveBeenCalled();
    // A refused visitor does not use up their rate-limit allowance.
    expect(checkInquiry).not.toHaveBeenCalled();
  });

  it("accepts as usual when the pause is off", async () => {
    const { service, create } = makeHarness({ pause: { active: false, message: "" } });

    expect((await service.submit(makeInput(), context)).success).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("still gives a bot the same silent success, so a pause does not reveal the filters", async () => {
    const { service, create } = makeHarness({ pause: paused });

    const result = await service.submit(makeInput({ honeypot: "filled" }), context);

    expect(result.success).toBe(true);
    expect(create).not.toHaveBeenCalled();
  });
});
