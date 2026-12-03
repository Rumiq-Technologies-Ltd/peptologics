import { describe, expect, it } from "vitest";

import { SETTINGS_GROUPS } from "@/features/settings/constants/registry";

import { SETTINGS_NAV, settingsHrefOf } from "./settingsNav";

describe("settings pages", () => {
  it("has exactly one page for each settings group", () => {
    expect(SETTINGS_NAV.map((item) => item.id).sort()).toEqual([...SETTINGS_GROUPS].sort());
  });

  it("keeps General at the address every earlier link uses", () => {
    expect(settingsHrefOf("store")).toBe("/admin/settings");
  });

  it("finds each group's page, and falls back to General for anything else", () => {
    expect(settingsHrefOf("recipients")).toBe("/admin/settings/notifications");
    expect(settingsHrefOf("pause")).toBe("/admin/settings/inquiries");
    expect(settingsHrefOf("compliance")).toBe("/admin/settings/compliance");
    expect(settingsHrefOf("nope")).toBe("/admin/settings");
    expect(settingsHrefOf(null)).toBe("/admin/settings");
  });
});
