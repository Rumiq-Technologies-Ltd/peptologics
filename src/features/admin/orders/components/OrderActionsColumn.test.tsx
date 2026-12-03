import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const actions = vi.hoisted(() => ({
  changeOrderStatusAction: vi.fn(),
  addOrderNoteAction: vi.fn(),
  hideOrderAction: vi.fn(),
  restoreOrderAction: vi.fn(),
}));
vi.mock("@/features/admin/orders/actions/orderActions", () => actions);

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

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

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

/** The saved version remounts the cards; the success line must survive that. */
describe("OrderActionsColumn messages across the remount", () => {
  it("shows one status card and 'Status saved.' after a status save", async () => {
    actions.changeOrderStatusAction.mockResolvedValue({ success: true, message: "Status saved." });
    const { rerender } = render(<OrderActionsColumn order={order()} notes={[]} />);

    await userEvent.selectOptions(screen.getByLabelText("Order status"), "contacted");
    await userEvent.click(screen.getByRole("button", { name: "Save status" }));
    rerender(<OrderActionsColumn order={order({ status: "contacted", version: 1 })} notes={[]} />);

    expect(screen.getAllByLabelText("Order status")).toHaveLength(1);
    expect(screen.getByText("Status saved.")).toBeInTheDocument();
  });

  it("shows 'Order hidden as test or spam.' after hiding", async () => {
    actions.hideOrderAction.mockResolvedValue({
      success: true,
      message: "Order hidden as test or spam.",
    });
    const { rerender } = render(<OrderActionsColumn order={order()} notes={[]} />);

    await userEvent.click(screen.getByRole("button", { name: "Mark as test / spam" }));
    await userEvent.click(screen.getByRole("button", { name: "Hide order" }));
    rerender(
      <OrderActionsColumn
        order={order({ deletedAt: "2026-12-02T10:00:00.000Z", version: 1 })}
        notes={[]}
      />,
    );

    expect(screen.getByText("Order hidden as test or spam.")).toBeInTheDocument();
  });

  it("shows 'Order restored.' after restoring", async () => {
    actions.restoreOrderAction.mockResolvedValue({ success: true, message: "Order restored." });
    const hidden = order({ deletedAt: "2026-12-02T10:00:00.000Z", version: 1 });
    const { rerender } = render(<OrderActionsColumn order={hidden} notes={[]} />);

    await userEvent.click(screen.getByRole("button", { name: "Restore order" }));
    await userEvent.click(screen.getAllByRole("button", { name: "Restore order" }).at(-1)!);
    rerender(<OrderActionsColumn order={order({ version: 2 })} notes={[]} />);

    expect(screen.getByText("Order restored.")).toBeInTheDocument();
  });
});
