import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));

const actions = vi.hoisted(() => ({ addOrderNoteAction: vi.fn() }));
vi.mock("@/features/admin/orders/actions/orderActions", () => actions);

import { OrderNotes, initialsOf } from "@/features/admin/orders/components/OrderNotes";
import type { AdminOrderNote } from "@/features/admin/orders/types";

const ID = "11111111-1111-4111-8111-111111111111";
const NOTES: AdminOrderNote[] = [
  {
    id: "n1",
    body: "Called, left a voicemail.",
    authorEmail: "owner@example.com",
    authorRole: "owner",
    createdAt: "2026-11-21T09:30:00.000Z",
  },
];

beforeEach(() => vi.clearAllMocks());

describe("OrderNotes", () => {
  it("lists each note with who wrote it and when, with no edit or delete control", () => {
    render(<OrderNotes orderId={ID} notes={NOTES} />);

    expect(screen.getByText("Called, left a voicemail.")).toBeInTheDocument();
    expect(screen.getByText("owner@example.com")).toBeInTheDocument();
    expect(screen.getByText(/Owner/)).toBeInTheDocument();
    expect(screen.getByText("OW")).toBeInTheDocument();
    expect(document.querySelector("time")).toHaveAttribute("datetime", "2026-11-21T09:30:00.000Z");
    expect(screen.queryByRole("button", { name: /edit|delete|remove/i })).toBeNull();
  });

  it("says staff only", () => {
    render(<OrderNotes orderId={ID} notes={[]} />);
    expect(screen.getByText(/never shown to the customer or sent by email/)).toBeInTheDocument();
    expect(screen.getByText("No notes yet.")).toBeInTheDocument();
  });

  it("keeps Add note off until there is text, and counts characters", async () => {
    render(<OrderNotes orderId={ID} notes={[]} />);
    const button = screen.getByRole("button", { name: "Add note" });

    expect(button).toBeDisabled();
    expect(screen.getByText("0 / 2000")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Add a note"), "hello");
    expect(button).toBeEnabled();
    expect(screen.getByText("5 / 2000")).toBeInTheDocument();
  });

  it("adds a note, clears the box, confirms and refreshes", async () => {
    actions.addOrderNoteAction.mockResolvedValue({ success: true, message: "Note added." });
    render(<OrderNotes orderId={ID} notes={[]} />);

    const box = screen.getByLabelText("Add a note");
    await userEvent.type(box, "Spoke to them");
    await userEvent.click(screen.getByRole("button", { name: "Add note" }));

    expect(actions.addOrderNoteAction).toHaveBeenCalledWith(ID, "Spoke to them");
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Note added."));
    expect(box).toHaveValue("");
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps the text and shows the reason when the note is refused", async () => {
    actions.addOrderNoteAction.mockResolvedValue({
      success: false,
      code: "ERROR",
      message: "Unable to save the change. Please try again.",
    });
    render(<OrderNotes orderId={ID} notes={[]} />);

    const box = screen.getByLabelText("Add a note");
    await userEvent.type(box, "keep me");
    await userEvent.click(screen.getByRole("button", { name: "Add note" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Unable to save");
    expect(box).toHaveValue("keep me");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("lists notes oldest first so the newest sits just above the composer", () => {
    const newer: AdminOrderNote = {
      ...NOTES[0]!,
      id: "n2",
      body: "Second",
      createdAt: "2026-11-22T09:30:00.000Z",
    };
    render(<OrderNotes orderId={ID} notes={[newer, NOTES[0]!]} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Called, left a voicemail.");
    expect(items[1]).toHaveTextContent("Second");
  });

  it("limits the box to the maximum length", () => {
    render(<OrderNotes orderId={ID} notes={[]} />);
    expect(screen.getByLabelText("Add a note")).toHaveAttribute("maxlength", "2000");
  });
});

describe("initialsOf", () => {
  it("takes letters from the part before the @", () => {
    expect(initialsOf("ada.lovelace@example.com")).toBe("AL");
    expect(initialsOf("owner@example.com")).toBe("OW");
    expect(initialsOf("@example.com")).toBe("?");
  });
});
