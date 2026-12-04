import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "@/components/ui/button";

import { PendingLabel } from "./PendingLabel";

describe("PendingLabel", () => {
  it("is just the label while idle, named by the idle text", () => {
    render(
      <Button>
        <PendingLabel pending={false} idle="Save changes" busy="Saving…" />
      </Button>,
    );
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    // The busy layer, with its spinner, is not showing.
    expect(document.querySelector(".animate-spin")?.parentElement?.className).toContain(
      "invisible",
    );
  });

  it("shows a spinning icon and the busy text while pending, and the button is named by it", () => {
    render(
      <Button disabled>
        <PendingLabel pending idle="Save changes" busy="Saving…" />
      </Button>,
    );
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    const spinner = document.querySelector("svg.animate-spin");
    expect(spinner).not.toBeNull();
    expect(spinner?.getAttribute("aria-hidden")).toBe("true");
  });

  it("stops the spin under reduced motion", () => {
    render(<PendingLabel pending idle="Save" busy="Saving…" />);
    expect(document.querySelector("svg")?.getAttribute("class")).toContain(
      "motion-reduce:animate-none",
    );
  });

  it("keeps the button's width: both labels are always there, in one grid cell", () => {
    const { rerender, container } = render(
      <PendingLabel pending={false} idle="Save" busy="Saving…" />,
    );

    for (const pending of [false, true]) {
      rerender(<PendingLabel pending={pending} idle="Save" busy="Saving…" />);
      const layers = container.querySelectorAll("span > span");
      expect(layers).toHaveLength(2);
      expect(container.textContent).toContain("Save");
      expect(container.textContent).toContain("Saving…");
      for (const layer of Array.from(layers)) {
        expect(layer.className).toContain("col-start-1");
        expect(layer.className).toContain("row-start-1");
      }
      expect(container.firstElementChild?.className).toContain("inline-grid");
    }
  });

  it("hides the layer that is not showing from sight and from screen readers", () => {
    const { container, rerender } = render(
      <PendingLabel pending={false} idle="Save" busy="Saving…" />,
    );
    const [idle, busy] = Array.from(container.querySelectorAll("span > span"));
    expect(idle).not.toHaveAttribute("aria-hidden");
    expect(busy).toHaveAttribute("aria-hidden", "true");
    expect(busy.className).toContain("invisible");

    rerender(<PendingLabel pending idle="Save" busy="Saving…" />);
    const [idle2, busy2] = Array.from(container.querySelectorAll("span > span"));
    expect(idle2).toHaveAttribute("aria-hidden", "true");
    expect(idle2.className).toContain("invisible");
    expect(busy2).not.toHaveAttribute("aria-hidden");
  });
});
