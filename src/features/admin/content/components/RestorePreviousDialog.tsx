"use client";

import { ConfirmDialog } from "@/features/admin/components/ConfirmDialog";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import type { PreviousVersion } from "../types";

/**
 * The confirm step of "Restore previous". The restored text goes live at once, like any save,
 * which is why it asks. Neutral, not red: nothing is lost, because the text that is live now is
 * kept as the new "previous" version.
 */
export function RestorePreviousDialog({
  open,
  onOpenChange,
  previous,
  hasUnsavedChanges,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previous: PreviousVersion | null;
  hasUnsavedChanges: boolean;
  pending: boolean;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Restore the previous version?"
      description={
        <>
          {previous?.savedAt ? (
            <>
              Version {previous.version}, saved <LocalTime value={previous.savedAt} />, goes live
              now.
            </>
          ) : (
            "The original text that came with the site goes live now."
          )}{" "}
          The text that is live now is kept, so you can restore it again.
          {hasUnsavedChanges ? " Changes you have not saved will be lost." : ""}
        </>
      }
      confirmLabel="Restore previous"
      busy={pending}
      onConfirm={onConfirm}
    />
  );
}
