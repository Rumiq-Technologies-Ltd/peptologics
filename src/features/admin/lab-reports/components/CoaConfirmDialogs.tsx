"use client";

import { useState } from "react";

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
import { DEFAULT_PREVIOUS_LABEL } from "@/features/coa/constants/coaReports";
import { MAX_PREVIOUS_LABEL_LENGTH } from "@/features/admin/lab-reports/utils/coaRules";
import { previousLabelSchema } from "@/features/admin/lab-reports/validation/coaReport.schema";

interface ArchiveDialogProps {
  /** What is being archived, for the title; null keeps the dialog closed. */
  reportName: string | null;
  /** True when this is the product's last current report, so it will have no COA. */
  lastCurrent: boolean;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirms an archive. Nothing is deleted: the report is hidden and can be restored (D42). */
export function ArchiveReportDialog({
  reportName,
  lastCurrent,
  pending,
  onConfirm,
  onCancel,
}: ArchiveDialogProps) {
  return (
    <Dialog open={reportName !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Archive {reportName}?</DialogTitle>
          <DialogDescription>
            It will disappear from Lab Testing within about a minute.
            {lastCurrent
              ? " It is this product's only current report, so the product will have no COA."
              : ""}{" "}
            Nothing is deleted: you can restore it from the Archived list at any time.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            Keep it
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending ? "Archiving…" : "Archive report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface RestoreDialogProps {
  reportName: string | null;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function RestoreReportDialog({
  reportName,
  pending,
  onConfirm,
  onCancel,
}: RestoreDialogProps) {
  return (
    <Dialog open={reportName !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Restore {reportName}?</DialogTitle>
          <DialogDescription>
            It becomes a current report again and shows on Lab Testing within about a minute.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={pending}>
            {pending ? "Restoring…" : "Restore report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface SetPreviousDialogProps {
  reportName: string | null;
  /** The report that would go back to the archive, if there is one. */
  replacedName: string | null;
  pending: boolean;
  onConfirm: (label: string | undefined) => void;
  onCancel: () => void;
}

/** Chooses the button label and confirms making an archived report the "Previous certificate". */
export function SetPreviousDialog({
  reportName,
  replacedName,
  pending,
  onConfirm,
  onCancel,
}: SetPreviousDialogProps) {
  const [label, setLabel] = useState("");
  const parsed = previousLabelSchema.safeParse(label);

  return (
    <Dialog open={reportName !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Show {reportName} as the Previous certificate?</DialogTitle>
          <DialogDescription>
            Visitors see it behind a button on the current certificate.
            {replacedName ? ` ${replacedName} goes back to the Archived list.` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="previous-label">Button label (optional)</Label>
          <Input
            id="previous-label"
            value={label}
            maxLength={MAX_PREVIOUS_LABEL_LENGTH}
            placeholder={DEFAULT_PREVIOUS_LABEL}
            aria-invalid={parsed.success ? undefined : true}
            onChange={(event) => setLabel(event.target.value)}
          />
          {parsed.success ? null : (
            <p role="alert" className="text-sm text-red-700">
              {parsed.error.issues[0]?.message}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button
            onClick={() => parsed.success && onConfirm(parsed.data)}
            disabled={pending || !parsed.success}
          >
            {pending ? "Saving…" : "Set as previous"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
