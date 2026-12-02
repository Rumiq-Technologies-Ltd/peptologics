import { describe, expect, it } from "vitest";

import { normalizeCustomerEmail } from "@/features/discounts/utils/customerEmail";

describe("normalizeCustomerEmail", () => {
  it("lower-cases and trims", () => {
    expect(normalizeCustomerEmail("  Jane@Example.COM ")).toBe("jane@example.com");
  });

  it("strips a +tag from the local part", () => {
    expect(normalizeCustomerEmail("jane+promo@example.com")).toBe("jane@example.com");
    expect(normalizeCustomerEmail("Jane+a+b@Example.com")).toBe("jane@example.com");
  });

  it("keeps a plus that starts the local part and leaves other text alone", () => {
    expect(normalizeCustomerEmail("+x@example.com")).toBe("+x@example.com");
    expect(normalizeCustomerEmail("not-an-email")).toBe("not-an-email");
  });
});
