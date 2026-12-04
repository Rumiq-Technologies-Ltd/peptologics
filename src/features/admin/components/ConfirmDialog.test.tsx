import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ConfirmDialog, matchesConfirmText } from "./ConfirmDialog";

function setup(props: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title="Erase?"
      description="This cannot be undone."
      confirmLabel="Erase"
      onConfirm={onConfirm}
      {...props}
    />,
  );
  return { onConfirm, onOpenChange };
}

describe("matchesConfirmText", () => {
  it("ignores case and surrounding spaces", () => {
    expect(matchesConfirmText("  Person@Example.com ", "person@example.com")).toBe(true);
    expect(matchesConfirmText("person", "person@example.com")).toBe(false);
  });
});

describe("ConfirmDialog", () => {
  it("confirms straight away when no text is required", async () => {
    const { onConfirm } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Erase" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("keeps Confirm disabled until the required text is typed", async () => {
    const user = userEvent.setup();
    const { onConfirm } = setup({ tone: "danger", confirmText: "person@example.com" });

    const confirm = screen.getByRole("button", { name: "Erase" });
    expect(confirm).toBeDisabled();

    await user.type(screen.getByLabelText(/to confirm/), "person@exam");
    expect(confirm).toBeDisabled();

    await user.type(screen.getByLabelText(/to confirm/), "ple.com");
    expect(confirm).toBeEnabled();

    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("closes with Cancel and with Escape, and blocks Confirm while busy", async () => {
    const user = userEvent.setup();
    const { onOpenChange } = setup();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it("disables both buttons while busy", () => {
    setup({ busy: true });
    expect(screen.getByRole("button", { name: "Working…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});
