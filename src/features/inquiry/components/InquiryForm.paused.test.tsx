import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeProduct } from "@/test/factories";

const product = makeProduct();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/useCart", () => ({
  cartActions: { clear: vi.fn() },
  useCartCouponCode: () => null,
  useCartSummary: () => ({
    lines: [{ product, quantity: 1 }],
    totals: { lineCount: 1 },
  }),
}));

import { InquiryForm } from "@/features/inquiry/components/InquiryForm";

/** What a visitor sees when the server refuses because the owner paused inquiries (D50). */

const fetchMock = vi.fn();

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Full name"), "Ada Lovelace");
  await user.type(screen.getByLabelText("Email"), "ada@example.com");
  await user.type(screen.getByLabelText("Phone"), "5550100100");
  await user.type(screen.getByLabelText("Street address"), "1 Lab Way");
  await user.type(screen.getByLabelText("City"), "Springfield");
  await user.type(screen.getByLabelText("State"), "IL");
  await user.type(screen.getByLabelText("ZIP code"), "62701");
  await user.click(screen.getByRole("button", { name: /Send inquiry/ }));
}

describe("InquiryForm when the server says inquiries are paused", () => {
  it("replaces the form with the owner's message, in a calm state and not an error", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          message: "We are closed until 5 January.",
          code: "INQUIRIES_PAUSED",
        }),
        { status: 503 },
      ),
    );
    const user = userEvent.setup();
    render(<InquiryForm catalog={[product]} />);

    await fillAndSubmit(user);

    const notice = await screen.findByTestId("inquiries-paused");
    expect(notice).toHaveTextContent("Inquiries are paused for now");
    expect(notice).toHaveTextContent("We are closed until 5 January.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Browse products" })).toHaveAttribute(
      "href",
      "/products",
    );
  });
});
