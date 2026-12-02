import { describe, expect, it } from "vitest";

import { createDiscountService } from "@/features/discounts/services/discount.service";
import {
  FakeDiscountRepository,
  FIXED_NOW,
  makeDiscountItem,
} from "@/features/discounts/services/discount.fixtures";

const LINES = [
  {
    productId: "p1",
    productName: "PL3",
    strengthMg: 10,
    quantity: 2,
    unitPriceCents: 6000,
    subtotalCents: 12_000,
  },
];

function serviceWith(
  items: ReturnType<typeof makeDiscountItem>[],
  codes: Record<string, string> = {},
  repo = new FakeDiscountRepository(items, codes),
) {
  return { service: createDiscountService({ repository: repo }), repo };
}

const code = (over: Record<string, unknown> = {}) =>
  makeDiscountItem({
    id: "c1",
    method: "code",
    code: "LAB10",
    label: "10% off your order",
    ...over,
  });

describe("checkCode", () => {
  it("answers a valid code with its label, display form and amount", async () => {
    const { service } = serviceWith([code({ code_display: "Lab.10" })], { LAB10: "c1" });
    expect(await service.checkCode(" lab10 ", LINES, FIXED_NOW)).toEqual({
      valid: true,
      label: "10% off your order",
      displayCode: "Lab.10",
      discountCents: 1200,
    });
  });

  it("gives one generic answer for unknown, expired, turned-off, scheduled and used-up codes", async () => {
    const generic = { valid: false, message: "That code is not valid." };
    const cases = [
      serviceWith([], {}),
      serviceWith([code({ ends_at: "2026-12-10T11:00:00.000Z" })], { LAB10: "c1" }),
      serviceWith([code({ turned_off: true })], { LAB10: "c1" }),
      serviceWith([code({ starts_at: "2026-12-20T00:00:00.000Z" })], { LAB10: "c1" }),
      serviceWith([code({ max_uses: 1, use_count: 1 })], { LAB10: "c1" }),
    ];
    for (const { service } of cases) {
      expect(await service.checkCode("LAB10", LINES, FIXED_NOW)).toEqual(generic);
    }
  });

  it("explains a missing minimum, in words", async () => {
    const spend = serviceWith([code({ min_spend_cents: 20_000 })], { LAB10: "c1" });
    expect(await spend.service.checkCode("LAB10", LINES, FIXED_NOW)).toEqual({
      valid: false,
      message: "This code needs a minimum order of $200.00.",
    });
    const items = serviceWith([code({ min_items: 5 })], { LAB10: "c1" });
    expect(await items.service.checkCode("LAB10", LINES, FIXED_NOW)).toEqual({
      valid: false,
      message: "This code needs at least 5 items.",
    });
  });

  it("does not match an automatic discount by a code", async () => {
    const { service } = serviceWith([makeDiscountItem({ id: "a1", code: "SNEAKY" })], {
      SNEAKY: "a1",
    });
    expect((await service.checkCode("SNEAKY", LINES, FIXED_NOW)).valid).toBe(false);
  });
});

describe("resolveForInquiry", () => {
  const input = (rawCode?: string) => ({
    rawCode,
    lines: LINES,
    customerHash: "h1",
    now: FIXED_NOW,
  });

  it("applies the best automatic discount when no code is typed", async () => {
    const { service } = serviceWith([
      makeDiscountItem({ id: "a1", value: 5, label: "Small" }),
      makeDiscountItem({ id: "a2", value: 20, label: "Big" }),
    ]);
    const result = await service.resolveForInquiry(input());
    expect(result.application?.discount.id).toBe("a2");
    expect(result.application?.amountCents).toBe(2400);
    expect(result.notice).toBeNull();
  });

  it("lets a typed code win when it is worth more, and on a tie", async () => {
    const worth = serviceWith([makeDiscountItem({ id: "a1", value: 5 }), code({ value: 15 })], {
      LAB10: "c1",
    });
    expect((await worth.service.resolveForInquiry(input("LAB10"))).application?.discount.id).toBe(
      "c1",
    );

    const tie = serviceWith([makeDiscountItem({ id: "a1", value: 10 }), code({ value: 10 })], {
      LAB10: "c1",
    });
    expect((await tie.service.resolveForInquiry(input("LAB10"))).application?.discount.id).toBe(
      "c1",
    );
  });

  it("tells the visitor when an automatic discount beat a valid code", async () => {
    const { service } = serviceWith(
      [makeDiscountItem({ id: "a1", value: 30 }), code({ value: 10 })],
      { LAB10: "c1" },
    );
    const result = await service.resolveForInquiry(input("LAB10"));
    expect(result.application?.discount.id).toBe("a1");
    expect(result.notice).toBe("code_outbid");
  });

  it("sends the inquiry without a code that stopped being valid, and says so", async () => {
    for (const items of [
      [code({ turned_off: true })],
      [code({ max_uses: 1, use_count: 1 })],
      [code({ ends_at: "2026-12-10T11:00:00.000Z" })],
    ]) {
      const { service } = serviceWith(items, { LAB10: "c1" });
      expect(await service.resolveForInquiry(input("LAB10"))).toEqual({
        application: null,
        notice: "code_invalid",
      });
    }
    const unknown = serviceWith([]);
    expect((await unknown.service.resolveForInquiry(input("NOPE"))).notice).toBe("code_invalid");
  });

  it("refuses a once-per-customer discount to a customer who already used it", async () => {
    const repo = new FakeDiscountRepository([code({ once_per_customer: true })], { LAB10: "c1" });
    repo.markUsed("c1", "h1");
    const { service } = serviceWith([], {}, repo);

    expect(await service.resolveForInquiry(input("LAB10"))).toEqual({
      application: null,
      notice: "code_used",
    });
    // A different customer is fine.
    const other = await service.resolveForInquiry({ ...input("LAB10"), customerHash: "h2" });
    expect(other.application?.discount.id).toBe("c1");
  });

  it("applies nothing and says nothing when there is nothing to apply", async () => {
    const { service } = serviceWith([]);
    expect(await service.resolveForInquiry(input())).toEqual({ application: null, notice: null });
  });
});

describe("getPublicState", () => {
  it("gives the announcement and only active automatic discounts, never a code", async () => {
    const { service } = serviceWith(
      [
        makeDiscountItem({ id: "a1", announcement: "15% off this week", label: "Week sale" }),
        makeDiscountItem({ id: "a2", turned_off: true }),
        makeDiscountItem({ id: "a3", ends_at: "2026-12-09T00:00:00.000Z" }),
        code({ announcement: undefined }),
      ],
      { LAB10: "c1" },
    );

    const state = await service.getPublicState(FIXED_NOW);
    expect(state.announcement).toBe("15% off this week");
    expect(state.automatic.map((d) => d.id)).toEqual(["a1"]);
    expect(JSON.stringify(state)).not.toContain("LAB10");
  });

  it("falls back to no discounts when the read fails, instead of failing the page", async () => {
    const repo = new FakeDiscountRepository();
    repo.listItems = async () => {
      throw new Error("down");
    };
    const state = await createDiscountService({ repository: repo }).getPublicState(FIXED_NOW);
    expect(state).toMatchObject({ announcement: null, automatic: [] });
  });
});
