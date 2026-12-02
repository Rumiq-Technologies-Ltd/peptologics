import { describe, expect, it, vi } from "vitest";

import { createCodeCheckService } from "@/features/discounts/services/codeCheck.service";
import { createDiscountService } from "@/features/discounts/services/discount.service";
import {
  FakeDiscountRepository,
  makeDiscountItem,
} from "@/features/discounts/services/discount.fixtures";
import { makeProduct } from "@/test/factories";

const pl3 = makeProduct({ name: "PL3", priceCents: 6000, strengthMg: 10 });

function setup(options: { allowed?: boolean } = {}) {
  const repo = new FakeDiscountRepository(
    [makeDiscountItem({ id: "c1", method: "code", code: "LAB10", value: 10 })],
    { LAB10: "c1" },
  );
  const checkDiscountCode = vi.fn(async () => ({
    allowed: options.allowed ?? true,
    hitCount: 1,
    limit: 20,
    retryAfterSeconds: 600,
  }));
  const findByIds = vi.fn(async (ids: readonly string[]) =>
    [pl3].filter((p) => ids.includes(p.id)),
  );
  const service = createCodeCheckService({
    discounts: createDiscountService({ repository: repo }),
    products: { findByIds } as never,
    rateLimit: { checkDiscountCode } as never,
  });
  return { service, checkDiscountCode, findByIds };
}

describe("code check", () => {
  it("prices the cart from the catalog, never from the request, and answers with the amount", async () => {
    const { service, findByIds } = setup();

    const result = await service.check(
      { code: "lab10", items: [{ productId: pl3.id, quantity: 2 }] },
      "hashed-ip",
    );

    expect(findByIds).toHaveBeenCalledWith([pl3.id]);
    expect(result).toEqual({
      success: true,
      data: { valid: true, label: "10% off your order", displayCode: "LAB10", discountCents: 1200 },
    });
  });

  it("counts the attempt against its own rate-limit bucket and refuses when it is spent", async () => {
    const { service, checkDiscountCode, findByIds } = setup({ allowed: false });

    const result = await service.check(
      { code: "LAB10", items: [{ productId: pl3.id, quantity: 1 }] },
      "hashed-ip",
    );

    expect(checkDiscountCode).toHaveBeenCalledWith("hashed-ip");
    expect(result).toMatchObject({ success: false, code: "RATE_LIMITED", retryAfterSeconds: 600 });
    expect(findByIds).not.toHaveBeenCalled();
  });

  it("answers an unknown code with the same generic message as any other invalid one", async () => {
    const { service } = setup();
    const result = await service.check(
      { code: "GUESS", items: [{ productId: pl3.id, quantity: 1 }] },
      "ip",
    );
    expect(result).toEqual({
      success: true,
      data: { valid: false, message: "That code is not valid." },
    });
  });

  it("leaves out a product the catalog no longer has, instead of failing the preview", async () => {
    const { service } = setup();
    const result = await service.check(
      {
        code: "LAB10",
        items: [{ productId: "22222222-2222-4222-8222-222222222222", quantity: 1 }],
      },
      "ip",
    );
    expect(result).toEqual({
      success: true,
      data: { valid: false, message: "That code is not valid." },
    });
  });

  it("fails safely when the catalog cannot be read", async () => {
    const { service, findByIds } = setup();
    findByIds.mockRejectedValueOnce(new Error("down"));
    const result = await service.check(
      { code: "LAB10", items: [{ productId: pl3.id, quantity: 1 }] },
      "ip",
    );
    expect(result).toMatchObject({ success: false, code: "UNEXPECTED" });
  });
});
