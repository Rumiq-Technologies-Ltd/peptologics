import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ check: vi.fn(), sameOrigin: vi.fn(() => true) }));

vi.mock("@/services/container", () => ({
  getContainer: () => ({ codeCheck: { check: mocks.check } }),
}));
vi.mock("@/lib/security/request", () => ({
  isSameOrigin: mocks.sameOrigin,
  hashIp: (ip: string) => `hash:${ip}`,
}));
vi.mock("@/lib/security/clientIp", () => ({ getClientIp: () => "1.2.3.4" }));

import { POST } from "@/app/api/discounts/check/route";

const PRODUCT = "11111111-1111-4111-8111-111111111111";

function post(body: unknown): Promise<Response> {
  return POST(
    new Request("http://localhost/api/discounts/check", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.sameOrigin.mockReturnValue(true);
});

describe("POST /api/discounts/check", () => {
  it("passes the code, the lines and the hashed client to the service, never the raw address", async () => {
    mocks.check.mockResolvedValue({
      success: true,
      data: { valid: true, label: "10% off", displayCode: "LAB10", discountCents: 1200 },
    });

    const response = await post({ code: "lab10", items: [{ productId: PRODUCT, quantity: 2 }] });

    expect(response.status).toBe(200);
    expect(mocks.check).toHaveBeenCalledWith(
      { code: "lab10", items: [{ productId: PRODUCT, quantity: 2 }] },
      "hash:1.2.3.4",
    );
    expect(await response.json()).toMatchObject({
      success: true,
      data: { valid: true, discountCents: 1200 },
    });
  });

  it("answers a not-valid code with the generic message and a normal status", async () => {
    mocks.check.mockResolvedValue({
      success: true,
      data: { valid: false, message: "That code is not valid." },
    });

    const response = await post({ code: "x", items: [{ productId: PRODUCT, quantity: 1 }] });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { valid: false, message: "That code is not valid." },
    });
  });

  it("maps a spent rate limit to 429 with Retry-After", async () => {
    mocks.check.mockResolvedValue({
      success: false,
      code: "RATE_LIMITED",
      message: "Too many",
      retryAfterSeconds: 600,
    });

    const response = await post({ code: "x", items: [{ productId: PRODUCT, quantity: 1 }] });

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("600");
  });

  it("refuses a foreign origin, bad JSON and a bad body before the service is reached", async () => {
    mocks.sameOrigin.mockReturnValueOnce(false);
    expect((await post({ code: "x", items: [] })).status).toBe(403);
    expect((await post("{not json")).status).toBe(400);
    expect((await post({ code: "x", items: [] })).status).toBe(422);
    expect((await post({ code: "x", items: [{ productId: "nope", quantity: 1 }] })).status).toBe(
      422,
    );
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("never leaks an unexpected failure's detail", async () => {
    mocks.check.mockRejectedValue(new Error("table peptologics-prod exploded"));

    const response = await post({ code: "x", items: [{ productId: PRODUCT, quantity: 1 }] });

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toMatch(/peptologics/);
  });
});
