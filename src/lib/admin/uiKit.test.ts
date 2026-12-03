import { describe, expect, it } from "vitest";

import { uiKitEnabled } from "./uiKit";

describe("uiKitEnabled", () => {
  it("is off on production only", () => {
    expect(uiKitEnabled("production")).toBe(false);
    expect(uiKitEnabled("staging")).toBe(true);
    expect(uiKitEnabled("development")).toBe(true);
    expect(uiKitEnabled(undefined)).toBe(true);
  });
});
