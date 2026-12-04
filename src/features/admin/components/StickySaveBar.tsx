"use client";

import { Button } from "@/components/ui/button";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

interface StickySaveBarProps {
  /** The bar shows only while something has really changed. */
  dirty: boolean;
  saving?: boolean;
  /** The `id` of the form to submit, when the bar sits outside it. */
  formId?: string;
  saveLabel?: string;
  onDiscard: () => void;
}

/** "Unsaved changes · Discard · Save", pinned to the bottom of the viewport. */
export function StickySaveBar({
  dirty,
  saving = false,
  formId,
  saveLabel = "Save",
  onDiscard,
}: StickySaveBarProps) {
  if (!dirty) return null;

  return (
    <div
      role="region"
      aria-label="Unsaved changes"
      className="border-ink-200 shadow-panel sticky bottom-4 z-30 mt-6 flex items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3"
    >
      <p className="text-ink-950 text-sm font-medium">Unsaved changes</p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" onClick={onDiscard} disabled={saving}>
          Discard
        </Button>
        <Button type="submit" form={formId} disabled={saving}>
          <PendingLabel pending={saving} idle={saveLabel} busy="Saving…" />
        </Button>
      </div>
    </div>
  );
}
