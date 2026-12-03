import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));

const actions = vi.hoisted(() => ({
  changeOrderStatusAction: vi.fn(),
  hideOrderAction: vi.fn(),
  restoreOrderAction: vi.fn(),
}));
vi.mock("@/features/admin/orders/actions/orderActions", () => actions);

import { OrderHeader } from "./OrderHeader";
import type { AdminOrder } from "@/features/admin/orders/types";

const ID = "11111111-1111-4111-8111-111111111111";

function makeOrder(over: Partial<AdminOrder> = {}): AdminOrder {
  return {
    id: ID,
    orderNumber: "PL-001036",
    createdAt: "2026-11-20T10:00:00.000Z",
    customerName: "Ada Example",
    email: "ada@example.com",
    itemCount: 1,
    totalCents: 5000,
    status: "new",
    deletedAt: null,
    emailProblem: false,
    phone: "555",
    address: "1 Road",
    apartment: null,
    city: "City",
    state: "ST",
    zipCode: "1",
    country: "US",
    customerNotes: null,
    subtotalCents: 5000,
    couponCode: null,
    discountLabel: null,
    discountId: null,
    discountCents: 0,
    ruoAcknowledgedAt: null,
    customerId: "22222222-2222-4222-8222-222222222222",
    erasedAt: null,
    version: 3,
    updatedAt: "2026-11-20T10:00:00.000Z",
    ...over,
  };
}

async function chooseStatus(label: string): Promise<void> {
  await userEvent.click(screen.getByRole("combobox", { name: "Order status" }));
  await userEvent.click(await screen.findByRole("option", { name: label }));
}

beforeEach(() => vi.clearAllMocks());

describe("OrderHeader status", () => {
  it("shows the number, the badge beside it and the received time", () => {
    render(<OrderHeader order={makeOrder()} />);
    const title = screen.getByRole("heading", { level: 1, name: "PL-001036" });
    expect(title.parentElement).toHaveTextContent("New");
    expect(screen.getByRole("link", { name: /All orders/ })).toHaveAttribute(
      "href",
      "/admin/orders",
    );
    expect(document.querySelector("time")).toHaveAttribute("datetime", "2026-11-20T10:00:00.000Z");
  });

  it("saves on selection and toasts with Undo only after the server confirms", async () => {
    let finish!: (value: unknown) => void;
    actions.changeOrderStatusAction.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<OrderHeader order={makeOrder()} />);

    await chooseStatus("Contacted");
    expect(actions.changeOrderStatusAction).toHaveBeenCalledWith(ID, 3, "contacted");
    expect(notify.success).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: "Order status" })).toBeDisabled();

    await act(async () =>
      finish({
        success: true,
        message: "Status saved.",
        order: makeOrder({ version: 4, status: "contacted" }),
      }),
    );
    expect(notify.success).toHaveBeenCalledWith(
      "PL-001036: status changed to Contacted.",
      expect.objectContaining({ action: expect.objectContaining({ label: "Undo" }) }),
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it("puts the old status back and shows the error when the save fails", async () => {
    actions.changeOrderStatusAction.mockResolvedValue({
      success: false,
      code: "ERROR",
      message: "Unable to save the change. Please try again.",
    });
    render(<OrderHeader order={makeOrder()} />);

    await chooseStatus("Completed");
    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith(expect.stringMatching(/Unable to save/)),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: "Order status" })).toHaveTextContent("New");
  });

  it("undoes with the previous status and the version the save returned", async () => {
    actions.changeOrderStatusAction
      .mockResolvedValueOnce({ success: true, message: "ok", order: makeOrder({ version: 4 }) })
      .mockResolvedValueOnce({ success: true, message: "ok", order: makeOrder({ version: 5 }) });
    render(<OrderHeader order={makeOrder()} />);

    await chooseStatus("Contacted");
    const undo = notify.success.mock.calls[0]![1].action.onClick as () => void;
    await act(async () => undo());

    expect(actions.changeOrderStatusAction).toHaveBeenNthCalledWith(2, ID, 4, "new");
    await waitFor(() => expect(notify.success).toHaveBeenLastCalledWith("Change undone."));
  });

  it("shows the conflict message with Reload, applies no toast with Undo, and reverts", async () => {
    actions.changeOrderStatusAction.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This order was changed by someone else. Reload to see the latest.",
    });
    render(<OrderHeader order={makeOrder()} />);

    await chooseStatus("Confirmed");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("changed by someone else");
    expect(notify.success).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: "Order status" })).toHaveTextContent("New");

    await userEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(router.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("OrderHeader menu and hiding", () => {
  async function openMenu(): Promise<void> {
    await userEvent.click(screen.getByRole("button", { name: "Actions for PL-001036" }));
  }

  it("offers Open customer, Copy order number and Mark as test / spam", async () => {
    render(<OrderHeader order={makeOrder()} />);
    await openMenu();

    expect(screen.getByRole("menuitem", { name: "Open customer" })).toHaveAttribute(
      "href",
      "/admin/customers/22222222-2222-4222-8222-222222222222",
    );
    expect(screen.getByRole("menuitem", { name: "Copy order number" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Mark as test / spam…" })).toBeInTheDocument();
  });

  it("leaves out Open customer when the order has no customer", async () => {
    render(<OrderHeader order={makeOrder({ customerId: null })} />);
    await openMenu();
    expect(screen.queryByRole("menuitem", { name: "Open customer" })).toBeNull();
  });

  it("hides only after the confirm dialog and toasts once the server confirms", async () => {
    actions.hideOrderAction.mockResolvedValue({
      success: true,
      message: "Order hidden.",
      order: makeOrder({ version: 4, deletedAt: "2026-11-21T00:00:00.000Z" }),
    });
    render(<OrderHeader order={makeOrder()} />);

    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "Mark as test / spam…" }));
    expect(actions.hideOrderAction).not.toHaveBeenCalled();
    expect(await screen.findByText(/Nothing is deleted/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Hide order" }));
    expect(actions.hideOrderAction).toHaveBeenCalledWith(ID, 3);
    await waitFor(() =>
      expect(notify.success).toHaveBeenCalledWith("PL-001036 hidden as test / spam."),
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it("does not hide when the dialog is cancelled", async () => {
    render(<OrderHeader order={makeOrder()} />);
    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "Mark as test / spam…" }));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(actions.hideOrderAction).not.toHaveBeenCalled();
  });

  it("shows the banner on a hidden order, restores from it, and drops the hide item", async () => {
    actions.restoreOrderAction.mockResolvedValue({
      success: true,
      message: "Order restored.",
      order: makeOrder({ version: 4 }),
    });
    render(<OrderHeader order={makeOrder({ deletedAt: "2026-11-21T00:00:00.000Z" })} />);

    expect(screen.getByText(/Hidden as test \/ spam\./)).toBeInTheDocument();
    await openMenu();
    expect(screen.queryByRole("menuitem", { name: "Mark as test / spam…" })).toBeNull();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(actions.restoreOrderAction).toHaveBeenCalledWith(ID, 3);
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("PL-001036 restored."));
  });

  it("shows no banner on a visible order", () => {
    render(<OrderHeader order={makeOrder()} />);
    expect(screen.queryByText(/Hidden as test \/ spam\./)).toBeNull();
  });
});
