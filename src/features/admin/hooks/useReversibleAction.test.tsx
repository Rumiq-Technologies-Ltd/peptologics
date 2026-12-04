import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("../utils/notify", () => ({ notify }));

import { useReversibleAction } from "./useReversibleAction";

beforeEach(() => vi.clearAllMocks());

function setup(run: (value: string) => Promise<{ success: boolean; message?: string }>) {
  const apply = vi.fn();
  const hook = renderHook(() =>
    useReversibleAction<string>({
      run,
      apply,
      successMessage: (next) => `Changed to ${next}.`,
    }),
  );
  return { apply, ...hook };
}

describe("useReversibleAction", () => {
  it("shows the success toast with Undo only after the server confirms", async () => {
    let finish: (value: { success: boolean }) => void = () => undefined;
    const run = vi.fn(() => new Promise<{ success: boolean }>((resolve) => (finish = resolve)));
    const { result, apply } = setup(run);

    let outcome: Promise<boolean> = Promise.resolve(false);
    act(() => {
      outcome = result.current.execute("Contacted", "New");
    });

    expect(apply).toHaveBeenCalledWith("Contacted");
    expect(run).toHaveBeenCalledWith("Contacted");
    expect(notify.success).not.toHaveBeenCalled();

    await act(async () => {
      finish({ success: true });
      await outcome;
    });

    expect(notify.success).toHaveBeenCalledTimes(1);
    expect(notify.success).toHaveBeenCalledWith(
      "Changed to Contacted.",
      expect.objectContaining({ action: expect.objectContaining({ label: "Undo" }) }),
    );
  });

  it("puts the previous value back and shows the server's error when saving fails", async () => {
    const { result, apply } = setup(async () => ({ success: false, message: "Out of date." }));

    let saved = true;
    await act(async () => {
      saved = await result.current.execute("Contacted", "New");
    });

    expect(saved).toBe(false);
    expect(apply.mock.calls).toEqual([["Contacted"], ["New"]]);
    expect(notify.error).toHaveBeenCalledWith("Out of date.");
    expect(notify.success).not.toHaveBeenCalled();
  });

  it("treats a thrown error as a failure with a clear fallback message", async () => {
    const { result, apply } = setup(async () => {
      throw new Error("network");
    });

    await act(async () => {
      await result.current.execute("Contacted", "New");
    });

    expect(apply).toHaveBeenLastCalledWith("New");
    expect(notify.error).toHaveBeenCalledWith(expect.stringContaining("Nothing was changed"));
  });

  it("undoes through the same path: runs the previous value, then says it was undone", async () => {
    const run = vi.fn(async () => ({ success: true }));
    const { result, apply } = setup(run);

    await act(async () => {
      await result.current.execute("Contacted", "New");
    });
    const undo = notify.success.mock.calls[0][1].action.onClick as () => void;

    await act(async () => {
      undo();
      await Promise.resolve();
    });

    expect(run).toHaveBeenNthCalledWith(2, "New");
    expect(apply).toHaveBeenLastCalledWith("New");
    expect(notify.success).toHaveBeenLastCalledWith("Change undone.");
  });

  it("keeps the changed value and reports an error when the undo itself fails", async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false, message: "Could not undo." });
    const { result, apply } = setup(run);

    await act(async () => {
      await result.current.execute("Contacted", "New");
    });
    const undo = notify.success.mock.calls[0][1].action.onClick as () => void;
    await act(async () => {
      undo();
      await Promise.resolve();
    });

    // New was tried, then Contacted was put back because the undo failed.
    expect(apply.mock.calls.map((call) => call[0])).toEqual(["Contacted", "New", "Contacted"]);
    expect(notify.error).toHaveBeenCalledWith("Could not undo.");
  });
});
