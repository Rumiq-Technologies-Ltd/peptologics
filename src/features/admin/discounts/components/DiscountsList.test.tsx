import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));

const actions = vi.hoisted(() => ({ setDiscountTurnedOffAction: vi.fn() }));
vi.mock("@/features/admin/discounts/actions/discountActions", () => actions);

import { DiscountsList } from "@/features/admin/discounts/components/DiscountsList";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import type { DiscountListFilters } from "@/features/admin/discounts/utils/discountDisplay";

function discount(over: Partial<AdminDiscount> = {}): AdminDiscount {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    method: "code",
    kind: "order",
    valueType: "percent",
    value: 15,
    targets: [],
    minSpendCents: null,
    minItems: null,
    maxUses: 10,
    oncePerCustomer: false,
    startsAt: "2026-12-01T00:00:00.000Z",
    endsAt: null,
    turnedOff: false,
    label: "15% off your order",
    code: "LAB15",
    codeDisplay: null,
    announcement: null,
    version: 3,
    useCount: 4,
    totalDiscountCents: 6000,
    lastUsedAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    status: "active",
    ...over,
  };
}

const DISCOUNTS: AdminDiscount[] = [
  discount(),
  discount({
    id: "22222222-2222-4222-8222-222222222222",
    method: "automatic",
    code: null,
    label: "Spring sale",
    status: "scheduled",
  }),
  discount({
    id: "33333333-3333-4333-8333-333333333333",
    code: "OLD10",
    label: "10% off",
    turnedOff: true,
    status: "turned_off",
  }),
  discount({
    id: "44444444-4444-4444-8444-444444444444",
    code: "GONE5",
    label: "5% off",
    status: "expired",
  }),
];

const NO_FILTERS: DiscountListFilters = { status: "all", method: "all", search: "" };

function renderList(filters: DiscountListFilters = NO_FILTERS, discounts = DISCOUNTS) {
  return render(<DiscountsList discounts={discounts} filters={filters} />);
}

function row(name: RegExp): HTMLElement {
  return screen.getByRole("row", { name });
}

beforeEach(() => {
  vi.clearAllMocks();
  actions.setDiscountTurnedOffAction.mockResolvedValue({
    success: true,
    message: "Done.",
    discount: discount(),
  });
});

describe("DiscountsList filters", () => {
  it("shows a tab per status with counts, as links that keep the other filters", () => {
    renderList({ status: "all", method: "code", search: "lab" });

    const tabs = within(screen.getByRole("navigation", { name: "Discount status" }));
    expect(tabs.getByRole("link", { name: /^All\s*4$/ })).toHaveAttribute(
      "href",
      "/admin/discounts?method=code&q=lab",
    );
    expect(tabs.getByRole("link", { name: /^Active\s*1$/ })).toHaveAttribute(
      "href",
      "/admin/discounts?status=active&method=code&q=lab",
    );
    expect(tabs.getByRole("link", { name: /^Scheduled\s*1$/ })).toBeInTheDocument();
    expect(tabs.getByRole("link", { name: /^Used up\s*0$/ })).toBeInTheDocument();
  });

  it("lists only the status in the address, and marks that tab current", () => {
    renderList({ status: "turned_off", method: "all", search: "" });

    expect(screen.getByRole("link", { name: /^Turned off\s*1$/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "OLD10" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "LAB15" })).not.toBeInTheDocument();
  });

  it("filters by the method and search in the address", () => {
    renderList({ status: "all", method: "automatic", search: "" });
    expect(screen.getByRole("link", { name: "Spring sale" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "LAB15" })).not.toBeInTheDocument();
  });

  it("writes the search to the address after a pause in typing, with no Apply button", async () => {
    renderList();

    await userEvent.type(screen.getByRole("searchbox", { name: "Search by name or code" }), "lab");

    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
    expect(router.replace).toHaveBeenCalledWith("/admin/discounts?q=lab", { scroll: false });
    expect(screen.queryByRole("button", { name: /apply/i })).not.toBeInTheDocument();
  });

  it("writes the method to the address as soon as it is chosen", async () => {
    renderList({ status: "active", method: "all", search: "" });

    await userEvent.click(screen.getByRole("combobox", { name: "Method" }));
    await userEvent.click(await screen.findByRole("option", { name: "Automatic" }));

    expect(router.replace).toHaveBeenCalledWith("/admin/discounts?status=active&method=automatic", {
      scroll: false,
    });
  });

  it("says no discount matches, with a way to clear, and says none exist yet when there are none", () => {
    const { unmount } = renderList({ status: "all", method: "all", search: "zzz" });
    expect(screen.getByText("No discounts match")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/admin/discounts",
    );
    unmount();

    renderList(NO_FILTERS, []);
    expect(screen.getByText("No discounts yet")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Create discount" }).length).toBeGreaterThan(0);
  });
});

describe("DiscountsList rows", () => {
  it("opens a discount from its name, shows status and value, and offers Create discount", () => {
    renderList();

    const lab = row(/LAB15/);
    expect(within(lab).getByRole("link", { name: "LAB15" })).toHaveAttribute(
      "href",
      "/admin/discounts/11111111-1111-4111-8111-111111111111",
    );
    expect(within(lab).getByText("Active")).toBeInTheDocument();
    expect(within(lab).getByText("15% off")).toBeInTheDocument();
    expect(within(lab).getByText("4 of 10")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Create discount" })[0]).toHaveAttribute(
      "href",
      "/admin/discounts/new",
    );
  });

  it("offers Edit and Copy code for a code, and no Copy code for an automatic discount", async () => {
    renderList();

    await userEvent.click(screen.getByRole("button", { name: "Actions for LAB15" }));
    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Copy code" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: "Actions for Spring sale" }));
    expect(screen.queryByRole("menuitem", { name: "Copy code" })).not.toBeInTheDocument();
  });

  it("copies the code and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderList();

    await userEvent.click(screen.getByRole("button", { name: "Actions for LAB15" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Copy code" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("LAB15"));
    expect(notify.success).toHaveBeenCalledWith("Code copied.");
  });

  it("flags a chosen product that no longer exists", () => {
    render(
      <DiscountsList
        discounts={DISCOUNTS}
        filters={NO_FILTERS}
        warnings={{ [DISCOUNTS[0]!.id]: ["A chosen product is no longer for sale."] }}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("no longer for sale");
  });
});

describe("DiscountsList turn off and back on", () => {
  it("asks before turning off, with a neutral (not red) confirm, and does nothing on Cancel", async () => {
    renderList();

    await userEvent.click(screen.getByRole("button", { name: "Actions for LAB15" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Turn off…" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Turn off LAB15?");
    expect(dialog).toHaveTextContent("straight away");
    expect(actions.setDiscountTurnedOffAction).not.toHaveBeenCalled();

    const confirm = within(dialog).getByRole("button", { name: "Turn off" });
    expect(confirm.className).not.toMatch(/(^|\s)bg-(destructive|danger|red)/);

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(actions.setDiscountTurnedOffAction).not.toHaveBeenCalled();
  });

  it("turns off after Confirm with the version it was listed at, then toasts and refreshes", async () => {
    renderList();

    await userEvent.click(screen.getByRole("button", { name: "Actions for LAB15" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Turn off…" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Turn off" }),
    );

    await waitFor(() =>
      expect(actions.setDiscountTurnedOffAction).toHaveBeenCalledWith(
        "11111111-1111-4111-8111-111111111111",
        3,
        true,
      ),
    );
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Done."));
    expect(router.refresh).toHaveBeenCalled();
  });

  it("turns back on with one click and a toast only after the server confirms", async () => {
    let finish: (value: unknown) => void = () => undefined;
    actions.setDiscountTurnedOffAction.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderList();

    await userEvent.click(screen.getByRole("button", { name: "Actions for OLD10" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Turn back on" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(actions.setDiscountTurnedOffAction).toHaveBeenCalledWith(
        "33333333-3333-4333-8333-333333333333",
        3,
        false,
      ),
    );
    expect(notify.success).not.toHaveBeenCalled();

    finish({ success: true, message: "OLD10 is on again.", discount: discount() });
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("OLD10 is on again."));
  });

  it("shows an error toast, not a success, when the server refuses, and refreshes on a conflict", async () => {
    actions.setDiscountTurnedOffAction.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This discount changed since you opened it. Reload.",
    });
    renderList();

    await userEvent.click(screen.getByRole("button", { name: "Actions for OLD10" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Turn back on" }));

    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith(
        "This discount changed since you opened it. Reload.",
      ),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(router.refresh).toHaveBeenCalled();
  });
});
