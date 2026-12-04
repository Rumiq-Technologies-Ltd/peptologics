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
import { Field } from "@/features/admin/components/Field";
import { DEFAULT_PREVIOUS_LABEL } from "@/features/coa/constants/coaEntry";
import { MAX_PREVIOUS_LABEL_LENGTH } from "@/features/admin/lab-reports/utils/coaRules";
import { previousLabelSchema } from "@/features/admin/lab-reports/validation/coaReport.schema";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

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
        <Field
          id="previous-label"
          label="Button label (optional)"
          error={parsed.success ? undefined : parsed.error.issues[0]?.message}
        >
          <Input
            id="previous-label"
            value={label}
            maxLength={MAX_PREVIOUS_LABEL_LENGTH}
            placeholder={DEFAULT_PREVIOUS_LABEL}
            aria-invalid={parsed.success ? undefined : true}
            aria-describedby={parsed.success ? undefined : "previous-label-error"}
            onChange={(event) => setLabel(event.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button
            onClick={() => parsed.success && onConfirm(parsed.data)}
            disabled={pending || !parsed.success}
          >
            <PendingLabel pending={pending} idle="Set as previous" busy="Saving…" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
