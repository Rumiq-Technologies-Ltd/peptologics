"use client";

import { useState } from "react";

import { notify } from "../utils/notify";

/** What a server action reports. Matches the admin actions' `{ success, message }`. */
export interface ReversibleResult {
  success: boolean;
  message?: string;
}

interface UseReversibleActionOptions<TValue> {
  /** Saves `value` on the server. The caller reads the current version inside it. */
  run: (value: TValue) => Promise<ReversibleResult>;
  /** Shows `value` in the control. Called on choice, on revert, and on undo. */
  apply: (value: TValue) => void;
  /** The success toast text, shown only once the server has confirmed. */
  successMessage: (next: TValue, previous: TValue) => string;
  undoneMessage?: string;
  failureMessage?: string;
}

const DEFAULT_FAILURE = "Could not save that change. Nothing was changed. Please try again.";

/**
 * A single reversible choice that saves on selection (D51 #3).
 *
 * The control shows the new value straight away, but success is reported only after the server
 * confirms. On failure the previous value goes back into the control and an error toast says so.
 * The success toast carries Undo, which saves the previous value through the same path.
 */
export function useReversibleAction<TValue>({
  run,
  apply,
  successMessage,
  undoneMessage = "Change undone.",
  failureMessage = DEFAULT_FAILURE,
}: UseReversibleActionOptions<TValue>): {
  execute: (next: TValue, previous: TValue) => Promise<boolean>;
  pending: boolean;
} {
  const [pending, setPending] = useState(false);

  /** Applies `to`, saves it, and puts `from` back (with an error toast) if the server refuses. */
  async function change(to: TValue, from: TValue): Promise<boolean> {
    apply(to);
    setPending(true);
    let result: ReversibleResult;
    try {
      result = await run(to);
    } catch {
      result = { success: false };
    } finally {
      setPending(false);
    }

    if (!result.success) {
      apply(from);
      notify.error(result.message || failureMessage);
      return false;
    }
    return true;
  }

  async function undo(previous: TValue, current: TValue): Promise<void> {
    if (await change(previous, current)) notify.success(undoneMessage);
  }

  async function execute(next: TValue, previous: TValue): Promise<boolean> {
    const saved = await change(next, previous);
    if (saved) {
      notify.success(successMessage(next, previous), {
        action: { label: "Undo", onClick: () => void undo(previous, next) },
      });
    }
    return saved;
  }

  return { execute, pending };
}
