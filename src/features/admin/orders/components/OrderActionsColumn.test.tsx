import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/admin/orders/actions/orderActions", () => ({
  changeOrderStatusAction: vi.fn(),
  addOrderNoteAction: vi.fn(),
  hideOrderAction: vi.fn(),
  restoreOrderAction: vi.fn(),
}));

import { OrderActionsColumn } from "@/features/admin/orders/components/OrderActionsColumn";
import type { AdminOrder } from "@/features/admin/orders/types";

function order(over: Partial<AdminOrder> = {}): AdminOrder {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    orderNumber: "PL-001001",
    status: "new",
    version: 0,
    deletedAt: null,
    ...over,
  } as AdminOrder;
}

afterEach(() => vi.restoreAllMocks());

/**
 * Saving an action bumps the order's version and the page re-renders with it. The status card
 * once appeared twice afterwards, because two siblings shared one key.
 */
describe("OrderActionsColumn after a save", () => {
  it.each([
    ["a status change", { status: "contacted" as const, version: 1 }],
    ["hiding", { deletedAt: "2026-12-02T10:00:00.000Z", version: 1 }],
    ["restoring", { deletedAt: null, version: 2 }],
  ])(
    "shows exactly one status card, one notes card and one visibility card after %s",
    (_n, next) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const { rerender } = render(<OrderActionsColumn order={order()} notes={[]} />);

      rerender(<OrderActionsColumn order={order(next)} notes={[]} />);

      expect(screen.getAllByLabelText("Order status")).toHaveLength(1);
      expect(screen.getAllByRole("heading", { name: "Status" })).toHaveLength(1);
      expect(screen.getAllByRole("heading", { name: "Staff notes" })).toHaveLength(1);
      expect(screen.getAllByRole("heading", { name: /Hidden order|Test or spam\?/ })).toHaveLength(
        1,
      );
      // React reports two children with one key; that is the bug itself.
      expect(error.mock.calls.flat().join(" ")).not.toMatch(/same key/);
    },
  );

  it("shows the new saved status after the version changes", () => {
    const { rerender } = render(<OrderActionsColumn order={order()} notes={[]} />);

    rerender(<OrderActionsColumn order={order({ status: "completed", version: 1 })} notes={[]} />);

    expect(screen.getByLabelText("Order status")).toHaveValue("completed");
  });
});
