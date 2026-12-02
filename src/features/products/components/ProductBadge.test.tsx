import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));

import { ProductCard } from "@/features/products/components/ProductCard";
import { ProductRow } from "@/features/products/components/ProductRow";
import { makeProduct } from "@/test/factories";

const product = makeProduct({ name: "BPC-157", priceCents: 5000 });

/** The badge is text only: no crossed-out price, and the price itself never changes (D48). */
describe("sale badge", () => {
  it("shows on a card and a row, beside the unchanged price", () => {
    render(
      <ul>
        <ProductCard product={product} badge="10% off" />
        <ProductRow product={product} badge="10% off" />
      </ul>,
    );

    expect(screen.getAllByText("10% off")).toHaveLength(2);
    expect(screen.getAllByText("$50")).not.toHaveLength(0);
    expect(document.querySelector("s, del, .line-through")).toBeNull();
  });

  it("is absent without a discount", () => {
    render(
      <ul>
        <ProductCard product={product} />
        <ProductRow product={product} badge={null} />
      </ul>,
    );

    expect(screen.queryByText(/% off/)).not.toBeInTheDocument();
  });
});
