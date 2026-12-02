import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const actions = vi.hoisted(() => ({ inviteStaffAction: vi.fn() }));
vi.mock("@/features/admin/staff/actions/staffActions", () => actions);

import { InviteStaffForm } from "@/features/admin/staff/components/InviteStaffForm";

beforeEach(() => vi.clearAllMocks());

describe("InviteStaffForm", () => {
  it("offers Owner and Editor, defaulting to Editor", () => {
    render(<InviteStaffForm />);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Owner", "Editor"]);
    expect(screen.getByLabelText("Role")).toHaveValue("editor");
  });

  it("shows a specific message and sends nothing for a bad email", async () => {
    render(<InviteStaffForm />);
    await userEvent.type(screen.getByLabelText("Email address"), "not-an-email");
    await userEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveAttribute("aria-invalid", "true");
    expect(actions.inviteStaffAction).not.toHaveBeenCalled();
  });

  it("asks for an email when the field is empty", async () => {
    render(<InviteStaffForm />);
    await userEvent.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(await screen.findByText("Enter the person's email address.")).toBeInTheDocument();
  });

  it("sends the normalised email and role, shows success, clears the field and refreshes", async () => {
    actions.inviteStaffAction.mockResolvedValue({ success: true, message: "Invitation sent." });
    render(<InviteStaffForm />);

    await userEvent.type(screen.getByLabelText("Email address"), " New@Example.com ");
    await userEvent.selectOptions(screen.getByLabelText("Role"), "owner");
    await userEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    await waitFor(() =>
      expect(actions.inviteStaffAction).toHaveBeenCalledWith({
        email: "new@example.com",
        role: "owner",
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Invitation sent.");
    expect(screen.getByLabelText("Email address")).toHaveValue("");
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the server's friendly message when the invite fails", async () => {
    actions.inviteStaffAction.mockResolvedValue({
      success: false,
      code: "ERROR",
      message: "Someone with that email address is already on the staff list.",
    });
    render(<InviteStaffForm />);

    await userEvent.type(screen.getByLabelText("Email address"), "a@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("already on the staff list");
    expect(refresh).not.toHaveBeenCalled();
  });
});
