"use client";

import { AlertCircleIcon } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

interface ReorderBarProps {
  dirty: boolean;
  saving: boolean;
  error: { message: string; reload: boolean } | null;
  onSave: () => void;
  onCancel: () => void;
  onReload: () => void;
}

/** Shown for as long as the list is in reorder mode: what to do, Save order and Cancel. */
export function ReorderBar({ dirty, saving, error, onSave, onCancel, onReload }: ReorderBarProps) {
  return (
    <div className="border-ink-200 shadow-panel sticky bottom-4 z-30 mt-4 space-y-3 rounded-xl border bg-white p-4">
      {error ? (
        <Alert tone="danger" role="alert">
          <AlertCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="flex flex-wrap items-center gap-3">
            <span>{error.message}</span>
            {error.reload ? (
              <Button type="button" size="sm" variant="outline" onClick={onReload}>
                Reload the list
              </Button>
            ) : null}
          </div>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-950 text-sm font-medium">
          {dirty ? "Unsaved order" : "Reordering"}
          <span className="text-ink-600 font-normal">
            {" "}
            · Drag a handle, or focus it and press Space, then the arrow keys.
          </span>
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={onSave} disabled={!dirty || saving}>
            <PendingLabel pending={saving} idle="Save order" busy="Saving…" />
          </Button>
        </div>
      </div>
    </div>
  );
}
