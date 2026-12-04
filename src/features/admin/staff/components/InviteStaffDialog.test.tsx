import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));

const actions = vi.hoisted(() => ({ inviteStaffAction: vi.fn() }));
vi.mock("@/features/admin/staff/actions/staffActions", () => actions);

import { InviteStaffDialog } from "@/features/admin/staff/components/InviteStaffDialog";

beforeEach(() => vi.clearAllMocks());

async function openDialog(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: "Invite staff" }));
  return screen.findByRole("dialog");
}

describe("InviteStaffDialog", () => {
  it("opens from Invite staff with two role cards that describe the real rights, Editor chosen", async () => {
    render(<InviteStaffDialog />);
    const dialog = await openDialog();

    const radios = within(dialog).getAllByRole("radio");
    expect(radios.map((radio) => radio.getAttribute("value"))).toEqual(["owner", "editor"]);
    expect(within(dialog).getByRole("radio", { name: /^Editor/ })).toBeChecked();
    expect(dialog).toHaveTextContent("Lab reports, discounts, customer export and erase");
    expect(dialog).toHaveTextContent("Legal pages and compliance notices");
    expect(dialog).toHaveTextContent("Customers (notes and tags)");
    expect(dialog).toHaveTextContent(
      "Cannot see lab reports, discounts, staff, activity or settings.",
    );
  });

  it("shows a specific message and sends nothing for a bad email", async () => {
    render(<InviteStaffDialog />);
    const dialog = await openDialog();

    await userEvent.type(within(dialog).getByLabelText("Email address"), "not-an-email");
    await userEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

    expect(await within(dialog).findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Email address")).toHaveAttribute("aria-invalid", "true");
    expect(actions.inviteStaffAction).not.toHaveBeenCalled();
  });

  it("asks for an email when the field is empty", async () => {
    render(<InviteStaffDialog />);
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));
    expect(
      await within(dialog).findByText("Enter the person's email address."),
    ).toBeInTheDocument();
  });

  it("sends the normalised email and chosen role, then toasts, closes and refreshes", async () => {
    actions.inviteStaffAction.mockResolvedValue({ success: true, message: "Invitation sent." });
    render(<InviteStaffDialog />);
    const dialog = await openDialog();

    await userEvent.type(within(dialog).getByLabelText("Email address"), " New@Example.com ");
    await userEvent.click(within(dialog).getByRole("radio", { name: /^Owner/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

    await waitFor(() =>
      expect(actions.inviteStaffAction).toHaveBeenCalledWith({
        email: "new@example.com",
        role: "owner",
      }),
    );
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Invitation sent."));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps the dialog open with the server's message when the invite fails", async () => {
    actions.inviteStaffAction.mockResolvedValue({
      success: false,
      code: "ERROR",
      message: "Someone with that email address is already on the staff list.",
    });
    render(<InviteStaffDialog />);
    const dialog = await openDialog();

    await userEvent.type(within(dialog).getByLabelText("Email address"), "a@example.com");
    await userEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("already on the staff list");
    expect(notify.success).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
