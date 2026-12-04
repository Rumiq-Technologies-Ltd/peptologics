import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ role: "editor" as "owner" | "editor" }));
vi.mock("@/lib/admin/authorize.server", () => ({
  requireAdmin: vi.fn(async (options: { role: string }) => {
    if (options.role === "owner" && state.role !== "owner")
      throw new Error("REDIRECT:/admin/owner-only");
    return { sub: "s", email: "x@example.com", role: state.role };
  }),
}));
const search = vi.hoisted(() => vi.fn());
vi.mock("@/features/admin/search/services/container.server", () => ({
  getSearchService: () => ({ search }),
}));

import { requireAdmin } from "@/lib/admin/authorize.server";

import { searchAdminAction } from "./searchActions";

beforeEach(() => {
  vi.clearAllMocks();
  state.role = "editor";
  search.mockResolvedValue({ success: true, groups: [], partial: false });
});

describe("searchAdminAction", () => {
  it("checks the role before anything else, and passes the role on, so the server decides the groups", async () => {
    await searchAdminAction("pl3");
    expect(requireAdmin).toHaveBeenCalledWith({ role: "editor" });
    expect(search).toHaveBeenCalledWith("editor", "pl3");

    state.role = "owner";
    await searchAdminAction("pl3");
    expect(search).toHaveBeenLastCalledWith("owner", "pl3");
  });

  it("trims the text and refuses fewer than 2 or more than 60 characters without reading", async () => {
    expect(await searchAdminAction("  a ")).toMatchObject({ success: false });
    expect(await searchAdminAction("")).toMatchObject({ success: false });
    expect(await searchAdminAction("x".repeat(61))).toMatchObject({
      success: false,
      message: "Use 60 characters or fewer to search.",
    });
    expect(await searchAdminAction(42)).toMatchObject({ success: false });
    expect(search).not.toHaveBeenCalled();

    await searchAdminAction("  pl3  ");
    expect(search).toHaveBeenCalledWith("editor", "pl3");
  });

  it("gives a friendly message, not the error, when the service throws", async () => {
    search.mockRejectedValue(new Error("DynamoDB down at table-secret"));
    const outcome = await searchAdminAction("pl3");
    expect(outcome).toEqual({
      success: false,
      message: "Search is not available right now. Try again in a moment.",
    });
  });
});
