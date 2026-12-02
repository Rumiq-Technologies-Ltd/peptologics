import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const actions = vi.hoisted(() => ({
  changeStaffRoleAction: vi.fn(),
  resendInviteAction: vi.fn(),
  turnOffStaffAction: vi.fn(),
  turnOnStaffAction: vi.fn(),
}));
vi.mock("@/features/admin/staff/actions/staffActions", () => actions);

import { StaffTable } from "@/features/admin/staff/components/StaffTable";
import type { StaffMember } from "@/features/admin/staff/types";

const MEMBERS: StaffMember[] = [
  {
    id: "me",
    email: "me@example.com",
    role: "owner",
    status: "active",
    createdAt: "2026-12-01T10:00:00.000Z",
    isYou: true,
  },
  {
    id: "ed",
    email: "ed@example.com",
    role: "editor",
    status: "active",
    createdAt: "2026-12-01T10:00:00.000Z",
    isYou: false,
  },
  {
    id: "inv",
    email: "inv@example.com",
    role: "editor",
    status: "invited",
    createdAt: null,
    isYou: false,
  },
  {
    id: "off",
    email: "off@example.com",
    role: "editor",
    status: "off",
    createdAt: null,
    isYou: false,
  },
];

function row(email: string): HTMLElement {
  return screen.getByRole("row", { name: new RegExp(email) });
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const fn of Object.values(actions))
    fn.mockResolvedValue({ success: true, message: "Done." });
});

describe("StaffTable", () => {
  it("shows email, role, status and created date, and no actions on your own row", () => {
    render(<StaffTable members={MEMBERS} />);

    expect(within(row("me@example.com")).getByText("(you)")).toBeInTheDocument();
    expect(within(row("me@example.com")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(row("ed@example.com")).getByText("Editor")).toBeInTheDocument();
    expect(within(row("inv@example.com")).getByText("Invited")).toBeInTheDocument();
    expect(within(row("off@example.com")).getByText("Turned off")).toBeInTheDocument();
  });

  it("offers 'Send invitation again' only to someone still invited, and sends it without asking", async () => {
    render(<StaffTable members={MEMBERS} />);

    expect(
      within(row("ed@example.com")).queryByRole("button", { name: "Send invitation again" }),
    ).toBeNull();
    await userEvent.click(
      within(row("inv@example.com")).getByRole("button", { name: "Send invitation again" }),
    );

    await waitFor(() => expect(actions.resendInviteAction).toHaveBeenCalledWith("inv"));
    expect(await screen.findByRole("status")).toHaveTextContent("Done.");
    expect(refresh).toHaveBeenCalled();
  });

  it("asks first before a role change, says it takes 30 minutes, and does nothing on Cancel", async () => {
    render(<StaffTable members={MEMBERS} />);

    await userEvent.click(
      within(row("ed@example.com")).getByRole("button", { name: "Make Owner" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Make ed@example.com Owner?");
    expect(dialog).toHaveTextContent("within 30 minutes");
    expect(actions.changeStaffRoleAction).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(actions.changeStaffRoleAction).not.toHaveBeenCalled();
  });

  it("changes the role only after Confirm", async () => {
    render(<StaffTable members={MEMBERS} />);

    await userEvent.click(
      within(row("ed@example.com")).getByRole("button", { name: "Make Owner" }),
    );
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Change role" }),
    );

    await waitFor(() => expect(actions.changeStaffRoleAction).toHaveBeenCalledWith("ed", "owner"));
  });

  it("asks first before turning someone off", async () => {
    render(<StaffTable members={MEMBERS} />);

    await userEvent.click(within(row("ed@example.com")).getByRole("button", { name: "Turn off" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Turn off ed@example.com?");
    expect(actions.turnOffStaffAction).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: "Turn off" }));
    await waitFor(() => expect(actions.turnOffStaffAction).toHaveBeenCalledWith("ed"));
  });

  it("turns someone back on with one click", async () => {
    render(<StaffTable members={MEMBERS} />);
    await userEvent.click(
      within(row("off@example.com")).getByRole("button", { name: "Turn back on" }),
    );
    await waitFor(() => expect(actions.turnOnStaffAction).toHaveBeenCalledWith("off"));
  });

  it("shows a refusal from the server in an alert and does not refresh", async () => {
    actions.turnOffStaffAction.mockResolvedValue({
      success: false,
      code: "VALIDATION_FAILED",
      message: "There must always be at least one active Owner.",
    });
    render(<StaffTable members={MEMBERS} />);

    await userEvent.click(within(row("ed@example.com")).getByRole("button", { name: "Turn off" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Turn off" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("at least one active Owner");
    expect(refresh).not.toHaveBeenCalled();
  });
});
