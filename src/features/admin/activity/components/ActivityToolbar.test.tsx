import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { ActivityToolbar } from "./ActivityToolbar";

const MONTHS = ["2026-12", "2026-11", "2026-10"];

beforeEach(() => vi.clearAllMocks());

describe("ActivityToolbar", () => {
  it("shows the month as words and applies a new month at once, with no Show button", async () => {
    render(<ActivityToolbar month="2026-12" months={MONTHS} person="" area="" />);

    expect(screen.getByRole("combobox", { name: "Month" })).toHaveTextContent("December 2026");
    expect(screen.queryByRole("button", { name: /^show$/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("combobox", { name: "Month" }));
    await userEvent.click(await screen.findByRole("option", { name: "November 2026" }));

    expect(router.replace).toHaveBeenCalledWith("/admin/activity?month=2026-11", {
      scroll: false,
    });
  });

  it("applies an area at once and keeps the month", async () => {
    render(<ActivityToolbar month="2026-11" months={MONTHS} person="" area="" />);

    await userEvent.click(screen.getByRole("combobox", { name: "Area" }));
    await userEvent.click(await screen.findByRole("option", { name: "Staff" }));

    expect(router.replace).toHaveBeenCalledWith("/admin/activity?month=2026-11&area=staff", {
      scroll: false,
    });
  });

  it("applies the person after a pause in typing", async () => {
    render(<ActivityToolbar month="2026-12" months={MONTHS} person="" area="" />);

    await userEvent.type(screen.getByRole("searchbox", { name: "Person (email contains)" }), "ana");

    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
    expect(router.replace).toHaveBeenCalledWith("/admin/activity?person=ana", { scroll: false });
  });
});
