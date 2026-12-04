import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { notify } from "./notify";

beforeEach(() => vi.clearAllMocks());

describe("notify durations", () => {
  it("keeps a toast with Undo for 10 seconds, so there is time to reach the button", () => {
    notify.success("Archived Sample.", { action: { label: "Undo", onClick: () => undefined } });
    notify.info("Moved.", { action: { label: "Undo", onClick: () => undefined } });

    expect(toast.success).toHaveBeenCalledWith(
      "Archived Sample.",
      expect.objectContaining({ duration: 10000 }),
    );
    expect(toast.info).toHaveBeenCalledWith("Moved.", expect.objectContaining({ duration: 10000 }));
  });

  it("keeps other success and info toasts at 5 seconds, and errors at 8", () => {
    notify.success("Saved.");
    notify.info("Nothing to save.");
    notify.error("Could not save.");

    expect(toast.success).toHaveBeenCalledWith(
      "Saved.",
      expect.objectContaining({ duration: 5000 }),
    );
    expect(toast.info).toHaveBeenCalledWith(
      "Nothing to save.",
      expect.objectContaining({ duration: 5000 }),
    );
    expect(toast.error).toHaveBeenCalledWith("Could not save.", { duration: 8000 });
  });
});
