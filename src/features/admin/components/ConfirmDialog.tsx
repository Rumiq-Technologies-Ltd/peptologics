"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** The plain-language consequence. */
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** `danger` (red) is for irreversible actions such as erasing personal data. */
  tone?: "neutral" | "danger";
  /** When set, the person must type this text before the confirm button works. */
  confirmText?: string;
  busy?: boolean;
  onConfirm: () => void;
}

/** Whether what was typed matches the required text. Ignores case and surrounding spaces. */
export function matchesConfirmText(typed: string, required: string): boolean {
  return typed.trim().toLowerCase() === required.trim().toLowerCase();
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "neutral",
  confirmText,
  busy = false,
  onConfirm,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState("");
  const blocked = confirmText !== undefined && !matchesConfirmText(typed, confirmText);

  function handleOpenChange(next: boolean): void {
    if (!next) setTyped("");
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {confirmText !== undefined ? (
          <div className="space-y-1.5">
            <Label htmlFor="confirm-dialog-text">
              Type <span className="admin-data font-semibold">{confirmText}</span> to confirm
            </Label>
            <Input
              id="confirm-dialog-text"
              value={typed}
              autoComplete="off"
              onChange={(event) => setTyped(event.target.value)}
            />
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "destructive" : "default"}
            onClick={onConfirm}
            disabled={busy || blocked}
          >
            <PendingLabel pending={busy} idle={confirmLabel} busy="Working…" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
