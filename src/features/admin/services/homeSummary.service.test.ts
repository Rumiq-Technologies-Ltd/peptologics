import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import type { AdminOrderSummary } from "@/features/admin/orders/types";

import { countRecent, loadHomeSummary, type HomeSummaryDeps } from "./homeSummary.service";

const NOW = new Date("2026-12-02T12:00:00.000Z");

function order(daysAgo: number, over: Partial<AdminOrderSummary> = {}): AdminOrderSummary {
  return {
    id: `o-${daysAgo}`,
    orderNumber: "PL-1",
    createdAt: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString(),
    customerName: "Test",
    email: "c@example.com",
    itemCount: 1,
    totalCents: 100,
    status: "new",
    deletedAt: null,
    emailProblem: false,
    ...over,
  };
}

let deps: HomeSummaryDeps;
const latest = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  latest.mockResolvedValue([{ id: "a1" }]);
  deps = {
    listRecentOrders: vi.fn(async () => [
      order(1),
      order(6),
      order(8),
      order(2, { deletedAt: "2026-12-01T00:00:00Z" }),
    ]),
    countNewInquiries: vi.fn(async () => 4),
    listProductStatuses: vi.fn(async () => [
      { status: "active" },
      { status: "active" },
      { status: "archived" },
    ]),
    activity: { latest },
    countActiveDiscounts: vi.fn(async () => 3),
    summarizeCustomers: vi.fn(async () => ({ total: 12, newThisMonth: 3 })),
  };
});

describe("countRecent", () => {
  it("counts visible orders from the last 7 days only", () => {
    expect(countRecent([order(1), order(6), order(8), order(2, { deletedAt: "x" })], NOW)).toBe(2);
  });
});

describe("loadHomeSummary", () => {
  it("gives an Owner every figure and the last 5 changes", async () => {
    const summary = await loadHomeSummary(deps, "owner", NOW);

    expect(summary).toMatchObject({
      inquiriesLast7Days: 2,
      inquiriesNew: 4,
      activeProducts: 2,
      activeDiscounts: 3,
      customers: { total: 12, newThisMonth: 3 },
    });
    expect(summary.recentChanges).toHaveLength(1);
    expect(latest).toHaveBeenCalledWith(NOW, 5);
  });

  it("gives an Editor the counts only and never reads the change log", async () => {
    const summary = await loadHomeSummary(deps, "editor", NOW);

    expect(summary.inquiriesNew).toBe(4);
    expect(summary.recentChanges).toBeNull();
    expect(latest).not.toHaveBeenCalled();
    // Discounts are Owner only: an Editor's summary never reads them.
    expect(summary.activeDiscounts).toBeNull();
    expect(deps.countActiveDiscounts).not.toHaveBeenCalled();
  });

  it("shows null for a figure whose read failed and keeps the others", async () => {
    vi.mocked(deps.countNewInquiries).mockRejectedValue(new Error("down"));
    vi.mocked(deps.listProductStatuses).mockRejectedValue(new Error("down"));
    vi.mocked(deps.countActiveDiscounts).mockRejectedValue(new Error("down"));
    latest.mockRejectedValue(new Error("down"));

    const summary = await loadHomeSummary(deps, "owner", NOW);

    expect(summary).toEqual({
      inquiriesLast7Days: 2,
      inquiriesNew: null,
      activeProducts: null,
      activeDiscounts: null,
      customers: { total: 12, newThisMonth: 3 },
      recentChanges: null,
    });
  });

  it("survives every read failing", async () => {
    vi.mocked(deps.listRecentOrders).mockRejectedValue(new Error("down"));
    vi.mocked(deps.countNewInquiries).mockRejectedValue(new Error("down"));
    vi.mocked(deps.listProductStatuses).mockRejectedValue(new Error("down"));
    vi.mocked(deps.countActiveDiscounts).mockRejectedValue(new Error("down"));
    vi.mocked(deps.summarizeCustomers).mockRejectedValue(new Error("down"));
    latest.mockRejectedValue(new Error("down"));

    await expect(loadHomeSummary(deps, "owner", NOW)).resolves.toEqual({
      inquiriesLast7Days: null,
      inquiriesNew: null,
      activeProducts: null,
      activeDiscounts: null,
      customers: null,
      recentChanges: null,
    });
  });
});
