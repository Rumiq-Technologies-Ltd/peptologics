import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const setTurnedOff = vi.hoisted(() => vi.fn());
vi.mock("@/features/admin/discounts/actions/discountActions", () => ({
  setDiscountTurnedOffAction: setTurnedOff,
}));

import { DiscountsTable } from "@/features/admin/discounts/components/DiscountsTable";
import type { AdminDiscount } from "@/features/admin/discounts/types";

function make(over: Partial<AdminDiscount>): AdminDiscount {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    method: "code",
    kind: "order",
    valueType: "percent",
    value: 10,
    targets: [],
    minSpendCents: null,
    minItems: null,
    maxUses: null,
    oncePerCustomer: false,
    startsAt: "2026-12-01T00:00:00.000Z",
    endsAt: null,
    turnedOff: false,
    label: "10% off your order",
    code: "LAB10",
    codeDisplay: null,
    announcement: null,
    version: 2,
    useCount: 3,
    totalDiscountCents: 3600,
    lastUsedAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    status: "active",
    ...over,
  };
}

const LIST = [
  make({ id: "a", code: "LAB10" }),
  make({ id: "b", method: "automatic", code: null, label: "Launch sale", status: "scheduled" }),
  make({ id: "c", code: "OLD5", label: "5% off", turnedOff: true, status: "turned_off" }),
];

beforeEach(() => vi.clearAllMocks());

describe("DiscountsTable", () => {
  it("lists status, value, uses and dates with a link to each discount", () => {
    render(<DiscountsTable discounts={LIST} />);

    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(screen.getByRole("link", { name: "LAB10" })).toHaveAttribute(
      "href",
      "/admin/discounts/a",
    );
    expect(screen.getByRole("link", { name: "Launch sale" })).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText("Active")).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText("$36.00 given")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create discount" })).toHaveAttribute(
      "href",
      "/admin/discounts/new",
    );
  });

  it("warns beside a discount whose chosen product no longer matches, and nowhere else", () => {
    render(
      <DiscountsTable
        discounts={LIST}
        warnings={{ a: ["No product named KPV any more — edit this discount"] }}
      />,
    );

    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "No product named KPV any more — edit this discount",
    );
  });

  it("filters by status, method and search", async () => {
    const user = userEvent.setup();
    render(<DiscountsTable discounts={LIST} />);

    await user.selectOptions(screen.getByLabelText("Status"), "scheduled");
    expect(screen.getAllByRole("row")).toHaveLength(2);

    await user.selectOptions(screen.getByLabelText("Status"), "all");
    await user.selectOptions(screen.getByLabelText("Method"), "code");
    expect(screen.getAllByRole("row")).toHaveLength(3);

    await user.type(screen.getByLabelText("Search"), "old");
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "OLD5" })).toBeInTheDocument();
  });

  it("shows an intentional empty state, and a no-match state", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<DiscountsTable discounts={[]} />);
    expect(screen.getByText(/There are no discounts yet/)).toBeInTheDocument();
    unmount();

    render(<DiscountsTable discounts={LIST} />);
    await user.type(screen.getByLabelText("Search"), "zzz");
    expect(screen.getByText("No discount matches those filters.")).toBeInTheDocument();
  });

  it("asks before turning a discount off, by its code, and then turns it off with its version", async () => {
    const user = userEvent.setup();
    setTurnedOff.mockResolvedValue({ success: true, message: "Turned off." });
    render(<DiscountsTable discounts={LIST} />);

    await user.click(
      within(screen.getAllByRole("row")[1] as HTMLElement).getByRole("button", {
        name: "Turn off",
      }),
    );

    expect(setTurnedOff).not.toHaveBeenCalled();
    expect(await screen.findByText("Turn off LAB10?")).toBeInTheDocument();
    expect(screen.getByText(/Customers can no longer use it/)).toBeInTheDocument();

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Turn off" }));

    expect(setTurnedOff).toHaveBeenCalledWith("a", 2, true);
    expect(await screen.findByText("Turned off.")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("names an automatic discount by its label in the confirm", async () => {
    const user = userEvent.setup();
    render(<DiscountsTable discounts={LIST} />);

    await user.click(
      within(screen.getAllByRole("row")[2] as HTMLElement).getByRole("button", {
        name: "Turn off",
      }),
    );

    expect(await screen.findByText("Turn off Launch sale?")).toBeInTheDocument();
  });

  it("does nothing when the confirm is cancelled", async () => {
    const user = userEvent.setup();
    render(<DiscountsTable discounts={LIST} />);

    await user.click(
      within(screen.getAllByRole("row")[1] as HTMLElement).getByRole("button", {
        name: "Turn off",
      }),
    );
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));

    expect(setTurnedOff).not.toHaveBeenCalled();
  });

  it("refreshes on a version conflict so the list shows what is saved", async () => {
    const user = userEvent.setup();
    setTurnedOff.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This discount changed since you opened it. Reload.",
    });
    render(<DiscountsTable discounts={LIST} />);

    await user.click(
      within(screen.getAllByRole("row")[1] as HTMLElement).getByRole("button", {
        name: "Turn off",
      }),
    );
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Turn off" }));

    expect(await screen.findByText(/changed since you opened it/)).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });
});
