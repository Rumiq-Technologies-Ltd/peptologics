"use client";

import { useState } from "react";
import { HistoryIcon } from "lucide-react";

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
import type { PreviousVersion } from "@/features/admin/content/types";

/** "Restore previous" with a confirm step. The restored text goes live at once, like any save. */
export function RestorePreviousButton({
  previous,
  hasUnsavedChanges,
  pending,
  onConfirm,
}: {
  previous: PreviousVersion | null;
  hasUnsavedChanges: boolean;
  pending: boolean;
  onConfirm: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={!previous || pending}
        onClick={() => setOpen(true)}
      >
        <HistoryIcon aria-hidden="true" /> Restore previous
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restore the previous version?</DialogTitle>
            <DialogDescription>
              {previous?.savedAt ? (
                <>
                  Version {previous.version}, saved <LocalTime value={previous.savedAt} />, goes
                  live now.
                </>
              ) : (
                "The original text that came with the site goes live now."
              )}{" "}
              The text that is live now is kept, so you can restore it again.
              {hasUnsavedChanges ? " Changes you have not saved will be lost." : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={async () => {
                await onConfirm();
                setOpen(false);
              }}
            >
              {pending ? "Restoring…" : "Restore previous"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
