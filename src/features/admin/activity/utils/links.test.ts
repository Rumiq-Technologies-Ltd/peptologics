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

describe("activityHref for settings changes", () => {
  it("links each settings group to its own page", () => {
    expect(activityHref("settings_saved", "store")).toBe("/admin/settings");
    expect(activityHref("settings_saved", "recipients")).toBe("/admin/settings/notifications");
    expect(activityHref("settings_paused", "pause")).toBe("/admin/settings/inquiries");
    expect(activityHref("settings_resumed", "pause")).toBe("/admin/settings/inquiries");
    expect(activityHref("settings_saved", "compliance")).toBe("/admin/settings/compliance");
  });

  it("still opens Settings when the entry names no known group", () => {
    expect(activityHref("settings_saved", "old-group")).toBe("/admin/settings");
    expect(activityHref("settings_test_email_sent", "recipients")).toBe(
      "/admin/settings/notifications",
    );
  });
});
