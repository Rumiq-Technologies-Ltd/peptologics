import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apply = vi.hoisted(() => vi.fn());
const clear = vi.hoisted(() => vi.fn());
vi.mock("@/store/discountCheck.store", () => ({
  discountCheckActions: { apply, clear },
}));

const cart = vi.hoisted(() => ({ code: null as string | null, setCouponCode: vi.fn() }));
vi.mock("@/hooks/useCart", () => ({
  useCartCouponCode: () => cart.code,
  cartActions: { setCouponCode: cart.setCouponCode },
}));

import { CouponField } from "@/features/cart/components/CouponField";
import type { CartDiscountView } from "@/hooks/useCartDiscount";

const ITEMS = [{ productId: "p1", quantity: 2 }];

const NONE: CartDiscountView = {
  applied: null,
  totalCents: 12_000,
  codeOutbidBy: null,
  checking: false,
  message: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  cart.code = null;
});

describe("CouponField", () => {
  it("asks the server about the typed code and does not clear the box until it is accepted", async () => {
    const user = userEvent.setup();
    apply.mockResolvedValue(false);
    render(<CouponField items={ITEMS} discount={NONE} />);

    await user.type(screen.getByLabelText("Have a coupon code?"), "nope");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    expect(apply).toHaveBeenCalledWith("nope", ITEMS);
    expect(screen.getByLabelText("Have a coupon code?")).toHaveValue("nope");
  });

  it("applies on Enter instead of submitting the form around it", async () => {
    const user = userEvent.setup();
    apply.mockResolvedValue(true);
    render(<CouponField items={ITEMS} discount={NONE} />);

    await user.type(screen.getByLabelText("Have a coupon code?"), "lab10{Enter}");

    expect(apply).toHaveBeenCalledWith("lab10", ITEMS);
  });

  it("shows the reason a code was rejected, tied to the field", () => {
    render(
      <CouponField
        items={ITEMS}
        discount={{ ...NONE, message: "This code needs a minimum order of $150.00." }}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "This code needs a minimum order of $150.00.",
    );
    expect(screen.getByLabelText("Have a coupon code?")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows the applied code in its promoted form with its amount, and removes it", async () => {
    const user = userEvent.setup();
    cart.code = "MOBIOHACK";
    render(
      <CouponField
        items={ITEMS}
        discount={{
          ...NONE,
          applied: {
            source: "code",
            label: "10% off your order",
            displayCode: "MO.BIOHACK",
            amountCents: 1200,
          },
          totalCents: 10_800,
        }}
      />,
    );

    expect(screen.getByText("MO.BIOHACK")).toBeInTheDocument();
    expect(screen.getByText("−$12.00 applied")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove coupon MO.BIOHACK" }));

    expect(cart.setCouponCode).toHaveBeenCalledWith(null);
    expect(clear).toHaveBeenCalled();
  });

  it("says which discount applied when an automatic one is worth more than a valid code", () => {
    render(
      <CouponField
        items={ITEMS}
        discount={{
          ...NONE,
          applied: {
            source: "automatic",
            label: "Launch sale",
            displayCode: null,
            amountCents: 3000,
          },
          codeOutbidBy: "Launch sale",
        }}
      />,
    );

    expect(screen.getByText("Launch sale")).toBeInTheDocument();
    expect(screen.getByText("−$30.00 applied automatically")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/Only one discount applies/);
  });

  it("keeps the code box available beside an automatic discount, for a code worth more", () => {
    render(
      <CouponField
        items={ITEMS}
        discount={{
          ...NONE,
          applied: {
            source: "automatic",
            label: "Launch sale",
            displayCode: null,
            amountCents: 1000,
          },
        }}
      />,
    );

    expect(screen.getByLabelText("Have a coupon code?")).toBeInTheDocument();
  });

  it("shows a checking note instead of the box while a stored code is re-checked", () => {
    cart.code = "LAB10";
    render(<CouponField items={ITEMS} discount={{ ...NONE, checking: true }} />);

    expect(screen.getByRole("status")).toHaveTextContent("Checking your code");
  });
});
