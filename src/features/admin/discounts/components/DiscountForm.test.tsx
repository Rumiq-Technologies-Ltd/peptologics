import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));

const actions = vi.hoisted(() => ({
  createDiscountAction: vi.fn(),
  updateDiscountAction: vi.fn(),
  setDiscountTurnedOffAction: vi.fn(),
}));
vi.mock("@/features/admin/discounts/actions/discountActions", () => actions);

import { DiscountForm } from "@/features/admin/discounts/components/DiscountForm";
import type { AdminDiscount } from "@/features/admin/discounts/types";

const CATALOG = [
  {
    name: "BPC-157",
    unit: "mg",
    strengths: [
      { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", strengthMg: 5 },
      { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", strengthMg: 10 },
    ],
  },
  {
    name: "PL3",
    unit: "mg",
    strengths: [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", strengthMg: 10 }],
  },
];

const EXISTING: AdminDiscount = {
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
  lastUsedAt: "2026-12-05T10:00:00.000Z",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  status: "active",
};

beforeEach(() => vi.clearAllMocks());

async function openHeaderMenu(
  user: ReturnType<typeof userEvent.setup>,
  item: string,
): Promise<void> {
  await user.click(screen.getByRole("button", { name: /^More actions for/ }));
  await user.click(screen.getByRole("menuitem", { name: item }));
}

const NOW = "2026-12-10T12:00:00.000Z";
function section(title: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${title}`) });
}

describe("DiscountForm (create)", () => {
  it("explains what is missing instead of submitting", async () => {
    const user = userEvent.setup();
    render(<DiscountForm catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />);

    await user.click(screen.getByRole("button", { name: "Create discount" }));

    expect(
      await screen.findByText("Enter a code of at least 3 letters or numbers."),
    ).toBeInTheDocument();
    expect(screen.getByText("Enter the name customers will see.")).toBeInTheDocument();
    expect(screen.getByText("Enter the discount value as a number.")).toBeInTheDocument();
    expect(actions.createDiscountAction).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Name customers see")).toHaveAttribute("aria-invalid", "true");
  });

  it("asks for at least one product when it applies to chosen products", async () => {
    const user = userEvent.setup();
    render(<DiscountForm catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />);

    await user.click(screen.getByRole("radio", { name: "Amount off chosen products" }));
    await user.click(screen.getByRole("button", { name: "Create discount" }));

    expect(await screen.findByText("Choose at least one product.")).toBeInTheDocument();
  });

  it("hides the code field for an automatic discount", async () => {
    const user = userEvent.setup();
    render(<DiscountForm catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />);

    expect(screen.getByLabelText("Code")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Automatic discount" }));
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
    expect(screen.getByText(/shipping line/)).toBeInTheDocument();
  });

  it("keeps the wording reminder one click away, in a popover", async () => {
    const user = userEvent.setup();
    render(<DiscountForm catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />);

    expect(screen.queryByText(/Limited-time offer/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Wording reminder" }));
    expect(await screen.findByText(/Limited-time offer/)).toBeInTheDocument();
    expect(screen.getByText(/never hidden by a discount/)).toBeInTheDocument();
  });

  it("sends the typed values, with the dates as exact instants, and goes to the new discount", async () => {
    const user = userEvent.setup();
    actions.createDiscountAction.mockResolvedValue({
      success: true,
      message: "Discount created.",
      discount: { ...EXISTING, id: "22222222-2222-4222-8222-222222222222" },
    });
    render(<DiscountForm catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />);

    await user.type(screen.getByLabelText("Code"), "LAB15");
    await user.type(screen.getByLabelText("Name customers see"), "15% off your order");
    await user.type(screen.getByLabelText("Percent off"), "15");
    await user.click(screen.getByRole("button", { name: "Create discount" }));

    await waitFor(() => expect(actions.createDiscountAction).toHaveBeenCalledTimes(1));
    const sent = actions.createDiscountAction.mock.calls[0]?.[0];
    expect(sent).toMatchObject({
      method: "code",
      code: "LAB15",
      label: "15% off your order",
      kind: "order",
      valueType: "percent",
      value: 15,
    });
    expect(sent.startsAt).toMatch(/Z$/);
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/admin/discounts/22222222-2222-4222-8222-222222222222?saved=1",
      ),
    );
  });

  it("shows a server field error, such as a taken code, next to the field", async () => {
    const user = userEvent.setup();
    actions.createDiscountAction.mockResolvedValue({
      success: false,
      code: "VALIDATION_FAILED",
      message: "Check the highlighted fields and try again.",
      fieldErrors: { code: ["Another discount already uses that code."] },
    });
    render(<DiscountForm catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />);

    await user.type(screen.getByLabelText("Code"), "LAB15");
    await user.type(screen.getByLabelText("Name customers see"), "15% off your order");
    await user.type(screen.getByLabelText("Percent off"), "15");
    await user.click(screen.getByRole("button", { name: "Create discount" }));

    expect(await screen.findByText("Another discount already uses that code.")).toBeInTheDocument();
  });
});

describe("DiscountForm (products)", () => {
  it("sends one strength by its product id and every strength by name only", async () => {
    const user = userEvent.setup();
    actions.createDiscountAction.mockResolvedValue({ success: false, code: "ERROR", message: "x" });
    render(<DiscountForm catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />);

    await user.click(screen.getByRole("radio", { name: "Automatic discount" }));
    await user.type(screen.getByLabelText("Name customers see"), "Sale");
    await user.type(screen.getByLabelText("Percent off"), "10");
    await user.click(screen.getByRole("radio", { name: "Amount off chosen products" }));
    await user.click(screen.getByRole("checkbox", { name: "10 mg" }));
    await user.click(screen.getByRole("checkbox", { name: /PL3/ }));
    await user.click(screen.getByRole("button", { name: "Create discount" }));

    await waitFor(() => expect(actions.createDiscountAction).toHaveBeenCalledTimes(1));
    expect(actions.createDiscountAction.mock.calls[0]?.[0].targets).toEqual([
      { productName: "BPC-157", productId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", strengthMg: 10 },
      { productName: "PL3", productId: null, strengthMg: null },
    ]);
  });

  it("shows the warning on the discount's page when a chosen product is gone", () => {
    render(
      <DiscountForm
        discount={{
          ...EXISTING,
          kind: "products",
          targets: [{ productName: "KPV", productId: null, strengthMg: null }],
        }}
        catalog={CATALOG}
        warnings={["No product named KPV any more — edit this discount"]}
        nowIso="2026-12-10T12:00:00.000Z"
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "No product named KPV any more — edit this discount",
    );
  });
});

describe("DiscountForm (edit)", () => {
  it("shows the report, saves with the version it was opened with and shows success", async () => {
    const user = userEvent.setup();
    actions.updateDiscountAction.mockResolvedValue({
      success: true,
      message: "Saved.",
      discount: { ...EXISTING, version: 4, label: "Changed" },
    });
    render(
      <DiscountForm discount={EXISTING} catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />,
    );

    expect(screen.getByText("Total discount given")).toBeInTheDocument();
    expect(screen.getByText("$60.00")).toBeInTheDocument();
    expect(screen.getByText("4 of 10")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Name customers see"));
    await user.type(screen.getByLabelText("Name customers see"), "Changed");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(actions.updateDiscountAction).toHaveBeenCalledTimes(1));
    expect(actions.updateDiscountAction.mock.calls[0]?.[0]).toBe(EXISTING.id);
    expect(actions.updateDiscountAction.mock.calls[0]?.[1]).toBe(3);
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Saved."));
  });

  it("offers Reload when someone else saved first", async () => {
    const user = userEvent.setup();
    actions.updateDiscountAction.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This discount changed since you opened it. Reload.",
    });
    render(
      <DiscountForm discount={EXISTING} catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />,
    );

    await user.clear(screen.getByLabelText("Name customers see"));
    await user.type(screen.getByLabelText("Name customers see"), "Changed");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("button", { name: "Reload" })).toBeInTheDocument();
  });

  it("asks before turning the discount off, then turns it off", async () => {
    const user = userEvent.setup();
    actions.setDiscountTurnedOffAction.mockResolvedValue({
      success: true,
      message: "Turned off.",
      discount: { ...EXISTING, turnedOff: true, status: "turned_off", version: 4 },
    });
    render(
      <DiscountForm discount={EXISTING} catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />,
    );

    await openHeaderMenu(user, "Turn off…");

    expect(actions.setDiscountTurnedOffAction).not.toHaveBeenCalled();
    expect(await screen.findByText("Turn off LAB15?")).toBeInTheDocument();
    expect(screen.getByText(/Customers can no longer use it/)).toBeInTheDocument();

    const confirm = within(screen.getByRole("dialog")).getByRole("button", { name: "Turn off" });
    expect(confirm.className).not.toMatch(/(^|\s)bg-(destructive|danger|red)/);
    await user.click(confirm);

    await waitFor(() =>
      expect(actions.setDiscountTurnedOffAction).toHaveBeenCalledWith(EXISTING.id, 3, true),
    );
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Turned off."));
    expect(await screen.findByText("Turned off")).toBeInTheDocument();
  });

  it("leaves the discount on when the confirm is cancelled", async () => {
    const user = userEvent.setup();
    render(
      <DiscountForm discount={EXISTING} catalog={CATALOG} nowIso="2026-12-10T12:00:00.000Z" />,
    );

    await openHeaderMenu(user, "Turn off…");
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }),
    );

    expect(actions.setDiscountTurnedOffAction).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("turns back on in one click, with no confirm", async () => {
    const user = userEvent.setup();
    actions.setDiscountTurnedOffAction.mockResolvedValue({
      success: true,
      message: "Turned back on.",
      discount: { ...EXISTING, version: 5 },
    });
    render(
      <DiscountForm
        discount={{ ...EXISTING, turnedOff: true, status: "turned_off" }}
        catalog={CATALOG}
        nowIso="2026-12-10T12:00:00.000Z"
      />,
    );

    await openHeaderMenu(user, "Turn back on");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(actions.setDiscountTurnedOffAction).toHaveBeenCalledWith(EXISTING.id, 3, false),
    );
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Turned back on."));
  });
});

describe("DiscountForm layout", () => {
  it("keeps method, value and applies-to open, and the optional sections closed with a summary", () => {
    render(<DiscountForm catalog={CATALOG} nowIso={NOW} />);

    expect(screen.getByRole("heading", { name: "Method" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Value" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Applies to" })).toBeInTheDocument();

    expect(section("Minimum requirement")).toHaveAttribute("aria-expanded", "false");
    expect(section("Minimum requirement")).toHaveTextContent("No minimum");
    expect(section("Usage limits")).toHaveAttribute("aria-expanded", "false");
    expect(section("Usage limits")).toHaveTextContent("No limit");
    expect(section("Active dates")).toHaveAttribute("aria-expanded", "false");
    expect(section("Active dates")).toHaveTextContent("Starts now · no end date");
    expect(section("Top strip announcement")).toHaveAttribute("aria-expanded", "false");
    expect(section("Top strip announcement")).toHaveTextContent("Not shown");
  });

  it("opens by itself the sections that already hold a value", () => {
    render(
      <DiscountForm
        discount={{
          ...EXISTING,
          minSpendCents: 20000,
          maxUses: 10,
          endsAt: "2026-12-31T00:00:00.000Z",
          announcement: "Save 15% this week",
        }}
        catalog={CATALOG}
        nowIso={NOW}
      />,
    );

    for (const title of [
      "Minimum requirement",
      "Usage limits",
      "Active dates",
      "Top strip announcement",
    ]) {
      expect(section(title)).toHaveAttribute("aria-expanded", "true");
    }
    expect(section("Minimum requirement")).toHaveTextContent("$200.00 minimum spend");
    expect(section("Usage limits")).toHaveTextContent("Up to 10 uses");
    expect(section("Top strip announcement")).toHaveTextContent("Shown in the top strip");
  });

  it("leaves the sections of a discount with no extra rules closed, and opens one on click", async () => {
    const user = userEvent.setup();
    render(
      <DiscountForm discount={{ ...EXISTING, maxUses: null }} catalog={CATALOG} nowIso={NOW} />,
    );

    expect(section("Usage limits")).toHaveAttribute("aria-expanded", "false");
    await user.click(section("Usage limits"));
    expect(section("Usage limits")).toHaveAttribute("aria-expanded", "true");
    await user.click(section("Usage limits"));
    expect(section("Usage limits")).toHaveAttribute("aria-expanded", "false");
  });

  it("opens a closed section when Save finds a problem inside it", async () => {
    const user = userEvent.setup();
    render(<DiscountForm catalog={CATALOG} nowIso={NOW} />);

    await user.type(screen.getByLabelText("Code"), "LAB15");
    await user.type(screen.getByLabelText("Name customers see"), "15% off");
    await user.type(screen.getByLabelText("Percent off"), "15");
    await user.click(section("Minimum requirement"));
    await user.click(screen.getByRole("combobox", { name: "Minimum" }));
    await user.click(await screen.findByRole("option", { name: "Minimum spend" }));
    await user.click(section("Minimum requirement"));
    expect(section("Minimum requirement")).toHaveAttribute("aria-expanded", "false");

    await user.click(screen.getByRole("button", { name: "Create discount" }));

    await waitFor(() =>
      expect(section("Minimum requirement")).toHaveAttribute("aria-expanded", "true"),
    );
    expect(actions.createDiscountAction).not.toHaveBeenCalled();
  });

  it("writes a live summary as the discount is typed", async () => {
    const user = userEvent.setup();
    render(<DiscountForm catalog={CATALOG} nowIso={NOW} />);

    const summary = screen.getByRole("region", { name: "Summary" });
    expect(summary).toHaveTextContent("Value not set");

    await user.type(screen.getByLabelText("Code"), "research2026");
    await user.type(screen.getByLabelText("Percent off"), "10");
    expect(summary).toHaveTextContent("10% off the whole order · code RESEARCH2026 · no end date");

    await user.click(screen.getByRole("radio", { name: "Automatic discount" }));
    expect(summary).toHaveTextContent("10% off the whole order · automatic · no end date");
  });

  it("shows the usage report beside the form when editing, and not when creating", () => {
    const { unmount } = render(<DiscountForm catalog={CATALOG} nowIso={NOW} />);
    expect(screen.queryByRole("region", { name: "Report" })).not.toBeInTheDocument();
    unmount();

    render(<DiscountForm discount={EXISTING} catalog={CATALOG} nowIso={NOW} />);
    expect(screen.getByRole("region", { name: "Report" })).toHaveTextContent(
      "Total discount given",
    );
  });
});

describe("DiscountForm unsaved changes", () => {
  function leave(): boolean {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it("shows the sticky save bar and warns on leaving only after a real change", async () => {
    const user = userEvent.setup();
    render(<DiscountForm discount={EXISTING} catalog={CATALOG} nowIso={NOW} />);

    expect(screen.queryByRole("region", { name: "Unsaved changes" })).not.toBeInTheDocument();
    expect(leave()).toBe(false);

    await user.type(screen.getByLabelText("Name customers see"), "!");
    expect(screen.getByRole("region", { name: "Unsaved changes" })).toBeInTheDocument();
    expect(leave()).toBe(true);

    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("region", { name: "Unsaved changes" })).not.toBeInTheDocument();
    expect(leave()).toBe(false);
  });

  it("toasts 'Discount created.' on arrival after a create, once", () => {
    render(
      <DiscountForm
        discount={EXISTING}
        catalog={CATALOG}
        nowIso={NOW}
        initialNotice="Discount created."
      />,
    );
    expect(notify.success).toHaveBeenCalledWith("Discount created.");
    expect(notify.success).toHaveBeenCalledTimes(1);
  });
});
