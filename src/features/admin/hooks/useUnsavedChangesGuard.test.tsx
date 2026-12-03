import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UNSAVED_MESSAGE, useUnsavedChangesGuard, valuesEqual } from "./useUnsavedChangesGuard";

afterEach(() => vi.restoreAllMocks());

describe("valuesEqual", () => {
  it("ignores key order and compares nested values", () => {
    expect(valuesEqual({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
    expect(valuesEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(valuesEqual([1], { 0: 1 })).toBe(false);
  });
});

describe("useUnsavedChangesGuard", () => {
  it("is not dirty, and does not guard, when the values are equal", () => {
    const { result } = renderHook(() => useUnsavedChangesGuard({ name: "a" }, { name: "a" }));
    expect(result.current).toBe(false);

    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it("asks the browser to confirm leaving once a value really changed", () => {
    const { result } = renderHook(() => useUnsavedChangesGuard({ name: "a" }, { name: "b" }));
    expect(result.current).toBe(true);

    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  function Page({ dirty }: { dirty: boolean }) {
    useUnsavedChangesGuard({ v: 1 }, { v: dirty ? 2 : 1 });
    return (
      <>
        <a href="/elsewhere">Orders</a>
        <a href="/elsewhere" target="_blank">
          Orders in new tab
        </a>
      </>
    );
  }

  /** A listener after the guard: it runs only if the guard let the click through. */
  function trackReachedClicks() {
    const reached = vi.fn((event: Event) => event.preventDefault());
    document.addEventListener("click", reached);
    return { reached, stop: () => document.removeEventListener("click", reached) };
  }

  it("blocks an in-app link when the person declines, and lets it through when they agree", () => {
    render(<Page dirty />);
    const { reached, stop } = trackReachedClicks();
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);

    fireEvent.click(screen.getByRole("link", { name: "Orders" }));
    expect(confirm).toHaveBeenCalledWith(UNSAVED_MESSAGE);
    expect(reached).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("link", { name: "Orders" }));
    expect(reached).toHaveBeenCalledTimes(1);
    stop();
  });

  it("does not ask for a new tab, or when nothing changed", () => {
    const confirm = vi.spyOn(window, "confirm");
    const { reached, stop } = trackReachedClicks();
    const { rerender } = render(<Page dirty />);
    fireEvent.click(screen.getByRole("link", { name: "Orders in new tab" }));
    expect(confirm).not.toHaveBeenCalled();

    rerender(<Page dirty={false} />);
    fireEvent.click(screen.getByRole("link", { name: "Orders" }));
    expect(confirm).not.toHaveBeenCalled();
    expect(reached).toHaveBeenCalledTimes(2);
    stop();
  });
});
