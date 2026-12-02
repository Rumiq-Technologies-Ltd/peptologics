"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon, CheckCircle2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import type { SettingsActionResult } from "@/features/admin/settings/actions/actionResult";
import type { GroupEdit } from "@/features/admin/settings/types";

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
      className="border-ink-200 space-y-5 rounded-lg border bg-white p-5"
    >
      <div>
        <h2 id={`${id}-title`} className="text-ink-950 text-lg font-semibold">
          {title}
        </h2>
        <p className="text-ink-700 mt-1 text-sm">{description}</p>
      </div>
      {children}
    </section>
  );
}

export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-ink-600 text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** "Version 3, saved 2 Dec 2026" or "Nothing saved yet". */
export function SavedStatus({ group }: { group: GroupEdit }) {
  return (
    <p className="text-ink-600 text-xs">
      {group.isDefault ? (
        "Nothing saved yet: the site uses its built-in values."
      ) : (
        <>
          Version {group.version}
          {group.updatedAt ? (
            <>
              , saved <LocalTime value={group.updatedAt} />
            </>
          ) : null}
          .
        </>
      )}
      {group.unreadable
        ? " The saved values can no longer be read, so the site uses the built-in ones. Saving replaces them."
        : ""}
    </p>
  );
}

/** The outcome of the last action: green for success, red with a reload button for a conflict. */
export function ResultNote({
  result,
  id,
}: {
  result: SettingsActionResult | { success: boolean; message: string; code?: string } | null;
  id: string;
}) {
  const router = useRouter();
  if (!result) return <div id={id} tabIndex={-1} aria-live="polite" className="outline-none" />;

  return (
    <div id={id} tabIndex={-1} aria-live="polite" className="outline-none">
      {result.success ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900"
        >
          <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {result.message}
        </p>
      ) : (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
        >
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
        </div>
      )}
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
            className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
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
            {busy ? "Saving…" : confirmLabel}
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
