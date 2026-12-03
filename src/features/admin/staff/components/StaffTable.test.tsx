import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));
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

async function openMenu(email: string): Promise<void> {
  await userEvent.click(within(row(email)).getByRole("button", { name: `Actions for ${email}` }));
}

describe("StaffTable", () => {
  it("shows person, role and status badges and the date, with no menu on your own row", () => {
    render(<StaffTable members={MEMBERS} />);

    expect(within(row("me@example.com")).getByText("(you)")).toBeInTheDocument();
    expect(within(row("me@example.com")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(row("ed@example.com")).getByText("Editor")).toBeInTheDocument();
    expect(within(row("ed@example.com")).getByText("Active")).toBeInTheDocument();
    expect(within(row("inv@example.com")).getByText("Invited")).toBeInTheDocument();
    expect(within(row("off@example.com")).getByText("Turned off")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Added" })).toBeInTheDocument();
  });

  it("offers Resend invitation only to someone still invited, and sends it without asking", async () => {
    render(<StaffTable members={MEMBERS} />);

    await openMenu("ed@example.com");
    expect(screen.queryByRole("menuitem", { name: "Resend invitation" })).toBeNull();
    await userEvent.keyboard("{Escape}");

    await openMenu("inv@example.com");
    await userEvent.click(screen.getByRole("menuitem", { name: "Resend invitation" }));

    await waitFor(() => expect(actions.resendInviteAction).toHaveBeenCalledWith("inv"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Done."));
    expect(refresh).toHaveBeenCalled();
  });

  it("asks first before a role change, says it takes 30 minutes, and does nothing on Cancel", async () => {
    render(<StaffTable members={MEMBERS} />);

    await openMenu("ed@example.com");
    await userEvent.click(screen.getByRole("menuitem", { name: "Make Owner" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Make ed@example.com Owner?");
    expect(dialog).toHaveTextContent("within 30 minutes");
    expect(actions.changeStaffRoleAction).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(actions.changeStaffRoleAction).not.toHaveBeenCalled();
  });

  it("changes the role only after Confirm, and shows a toast once the server confirms", async () => {
    render(<StaffTable members={MEMBERS} />);

    await openMenu("ed@example.com");
    await userEvent.click(screen.getByRole("menuitem", { name: "Make Owner" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Change role" }),
    );

    await waitFor(() => expect(actions.changeStaffRoleAction).toHaveBeenCalledWith("ed", "owner"));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Done."));
  });

  it("asks first before turning someone off, with a neutral (not red) confirm", async () => {
    render(<StaffTable members={MEMBERS} />);

    await openMenu("ed@example.com");
    await userEvent.click(screen.getByRole("menuitem", { name: "Turn off…" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Turn off ed@example.com?");
    expect(actions.turnOffStaffAction).not.toHaveBeenCalled();

    const confirm = within(dialog).getByRole("button", { name: "Turn off" });
    expect(confirm.className).not.toMatch(/(^|\s)bg-(destructive|danger|red)/);
    await userEvent.click(confirm);
    await waitFor(() => expect(actions.turnOffStaffAction).toHaveBeenCalledWith("ed"));
  });

  it("turns someone back on with one click and a toast", async () => {
    render(<StaffTable members={MEMBERS} />);

    await openMenu("off@example.com");
    expect(screen.queryByRole("menuitem", { name: /Make/ })).toBeNull();
    await userEvent.click(screen.getByRole("menuitem", { name: "Turn back on" }));

    await waitFor(() => expect(actions.turnOnStaffAction).toHaveBeenCalledWith("off"));
    await waitFor(() => expect(notify.success).toHaveBeenCalled());
  });

  it("shows a refusal from the server (such as the last Owner guard) as an error toast and does not refresh", async () => {
    actions.turnOffStaffAction.mockResolvedValue({
      success: false,
      code: "VALIDATION_FAILED",
      message: "There must always be at least one active Owner.",
    });
    render(<StaffTable members={MEMBERS} />);

    await openMenu("ed@example.com");
    await userEvent.click(screen.getByRole("menuitem", { name: "Turn off…" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Turn off" }),
    );

    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith("There must always be at least one active Owner."),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("says so when there is no staff", () => {
    render(<StaffTable members={[]} />);
    expect(screen.getByText("No staff yet")).toBeInTheDocument();
  });
});
