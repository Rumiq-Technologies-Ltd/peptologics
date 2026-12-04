import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ appEnv: "staging" as string | undefined, role: "owner" }));

vi.mock("@/lib/env", () => ({
  env: {
    get APP_ENV() {
      return state.appEnv;
    },
  },
}));
vi.mock("@/lib/admin/authorize.server", () => ({
  requireAdmin: async (options: { role: string }) => {
    if (options.role === "owner" && state.role !== "owner") throw new Error("REDIRECT");
    return { sub: "s", email: "owner@example.com", role: state.role };
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

import AdminUiKitPage from "./page";

beforeEach(() => {
  state.appEnv = "staging";
  state.role = "owner";
});

describe("/admin/ui-kit", () => {
  it("is a 404 on production, even for the Owner", async () => {
    state.appEnv = "production";
    await expect(AdminUiKitPage()).rejects.toThrow("NOT_FOUND");
  });

  it("renders for the Owner on staging and development", async () => {
    await expect(AdminUiKitPage()).resolves.toBeTruthy();
    state.appEnv = undefined;
    await expect(AdminUiKitPage()).resolves.toBeTruthy();
  });

  it("is Owner only: an Editor is sent away", async () => {
    state.role = "editor";
    await expect(AdminUiKitPage()).rejects.toThrow("REDIRECT");
  });
});
