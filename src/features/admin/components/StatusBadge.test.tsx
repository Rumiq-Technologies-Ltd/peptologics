import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";

import { ORDER_STATUSES } from "@/features/admin/orders/types";
import { STATUS_DISPLAY } from "../constants/statusTone";
import { StatusBadge } from "./StatusBadge";

describe("StatusBadge", () => {
  it("shows the name as text, so colour is never the only cue", () => {
    render(<StatusBadge domain="order" status="contacted" />);
    expect(screen.getByText("Contacted")).toBeInTheDocument();
  });

  it.each([
    ["order", "new", "info"],
    ["order", "contacted", "warning"],
    ["order", "confirmed", "success"],
    ["order", "completed", "success-solid"],
    ["order", "cancelled", "neutral"],
    ["product", "out_of_stock", "warning"],
    ["product", "archived", "neutral"],
    ["discount", "scheduled", "info"],
    ["discount", "turned_off", "neutral"],
    ["staff", "invited", "info"],
    ["flag", "no_coa", "warning"],
    ["flag", "hidden", "neutral"],
  ] as const)("%s %s uses the %s tone", (domain, status, tone) => {
    const { container } = render(
      <StatusBadge {...({ domain, status } as ComponentProps<typeof StatusBadge>)} />,
    );
    expect(container.firstElementChild).toHaveAttribute("data-tone", tone);
  });

  it("uses red for nothing: danger is for destructive actions only", () => {
    for (const domain of Object.values(STATUS_DISPLAY)) {
      for (const display of Object.values(domain)) {
        expect(display.tone).not.toBe("danger");
      }
    }
  });

  it("covers every order status at run time as well as in the types", () => {
    expect(Object.keys(STATUS_DISPLAY.order).sort()).toEqual([...ORDER_STATUSES].sort());
  });
});
