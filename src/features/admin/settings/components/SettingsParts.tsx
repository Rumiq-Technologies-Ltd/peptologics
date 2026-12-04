"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "lucide-react";

import { Alert } from "@/components/ui/alert";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import type { SettingsActionResult } from "@/features/admin/settings/actions/actionResult";
import type { GroupEdit } from "@/features/admin/settings/types";
import { notify } from "@/features/admin/utils/notify";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

/** Pieces the four Settings forms share, so they look and speak the same. */

export function SettingsCard({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="border-ink-200 space-y-5 rounded-xl border bg-white p-5"
    >
      <div>
        <h2 id={`${id}-title`} className="admin-card-title">
          {title}
        </h2>
        <p className="text-ink-700 mt-1 text-sm">{description}</p>
      </div>
      {children}
    </section>
  );
}

/**
 * "Last saved 2 Dec 2026, 3:00 PM" or "Nothing saved yet". The stored item also records who saved
 * it, but the screen's data does not carry that, so the person is not shown.
 */
export function SavedStatus({ group }: { group: GroupEdit }) {
  return (
    <p className="admin-hint">
      {group.isDefault ? (
        "Nothing saved yet: the site uses its built-in values."
      ) : group.updatedAt ? (
        <>
          Last saved <LocalTime value={group.updatedAt} />.
        </>
      ) : (
        "Saved."
      )}
      {group.unreadable
        ? " The saved values can no longer be read, so the site uses the built-in ones. Saving replaces them."
        : ""}
    </p>
  );
}

/** Success is a toast after the server confirms; a refusal is reported by `ResultNote`. */
export function reportOutcome(result: { success: boolean; message: string }): void {
  if (!result.success) notify.error(result.message);
  else if (result.message.startsWith("Nothing to save")) notify.info(result.message);
  else notify.success(result.message);
}

/** The last refusal, kept on the page (with a reload button for a conflict). Success is a toast. */
export function ResultNote({
  result,
  id,
}: {
  result: SettingsActionResult | { success: boolean; message: string; code?: string } | null;
  id: string;
}) {
  const router = useRouter();
  if (!result || result.success) {
    return <div id={id} tabIndex={-1} aria-live="polite" className="outline-none" />;
  }

  return (
    <div id={id} tabIndex={-1} aria-live="polite" className="outline-none">
      <Alert tone="danger" role="alert">
        <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div>
          <p>{result.message}</p>
          {"code" in result && result.code === "VERSION_CONFLICT" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => router.refresh()}
            >
              Reload the latest version
            </Button>
          ) : null}
        </div>
      </Alert>
    </div>
  );
}

/** The confirm step: names the change, says what it affects, and needs a click. */
export function ConfirmDialog({
  open,
  title,
  description,
  lines,
  warnings,
  confirmLabel,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  /** The change itself, such as "Minimum age 21 → 18". */
  lines: string[];
  /** Cautions shown under the change. */
  warnings: ReactNode[];
  confirmLabel: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {lines.length > 0 ? (
          <ul className="text-ink-950 list-disc space-y-1 pl-5 text-sm font-semibold">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
        {warnings.length > 0 ? (
          <div
            role="note"
            className="space-y-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"
          >
            {warnings.map((warning, index) => (
              <p key={index}>{warning}</p>
            ))}
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={onConfirm}>
            <PendingLabel pending={busy} idle={confirmLabel} busy="Saving…" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Focus the message after an action so a keyboard or screen-reader user lands on it. */
export function focusSoon(id: string): void {
  setTimeout(() => document.getElementById(id)?.focus(), 0);
}

/** Server field errors → React Hook Form errors. */
export function serverFieldErrors(result: {
  fieldErrors?: Record<string, string[]>;
}): [string, string][] {
  return Object.entries(result.fieldErrors ?? {})
    .filter(([path, messages]) => path !== "form" && messages[0])
    .map(([path, messages]) => [path, messages[0] as string]);
}
