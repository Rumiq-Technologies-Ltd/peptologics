import { describe, expect, it } from "vitest";

import { activityHref } from "./links";

describe("activityHref for product changes", () => {
  it("links a single-product change to the product", () => {
    expect(activityHref("product_updated", "abc-123")).toBe("/admin/products/abc-123");
  });

  it("links a whole-order save to the product list, not to a product called catalog", () => {
    expect(activityHref("product_reordered", "catalog")).toBe("/admin/products");
  });
});
