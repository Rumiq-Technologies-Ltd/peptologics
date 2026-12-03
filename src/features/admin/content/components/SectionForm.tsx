"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormProvider, useForm, useWatch, type FieldValues } from "react-hook-form";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import type { z } from "zod";
import { AlertCircleIcon } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ContentActionResult } from "@/features/admin/content/actions/actionResult";
import {
  restorePreviousSectionAction,
  saveSectionAction,
} from "@/features/admin/content/actions/contentActions";
import type { SectionEdit } from "@/features/admin/content/types";
import { livePathOf, pageTitleOf } from "@/features/admin/content/utils/contentOverview";
import { useUnsavedChangesGuard } from "@/features/admin/hooks/useUnsavedChangesGuard";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { notify } from "@/features/admin/utils/notify";
import { SECTIONS } from "@/features/content/constants/registry";

import { FieldRenderer } from "./ContentFields";
import { RestorePreviousDialog } from "./RestorePreviousDialog";
import { SectionEditorBar } from "./SectionEditorBar";
import { SectionPreview, hasPreview } from "./SectionPreview";
import { SECTION_FIELDS } from "./fields";

/** Focused after a failed save so a keyboard or screen-reader user lands on the message. */
const SUMMARY_ID = "content-form-summary";

export const PUBLISHED_MESSAGE = "Published. The live site shows it within about a minute.";
export const RESTORED_MESSAGE =
  "Restored the previous version. The live site shows it within about a minute.";
export const NO_CHANGES_MESSAGE = "Nothing to save: no changes.";

/**
 * Edits one section. Validates with the same schema the server action re-checks, keeps the version
 * it was opened with, and shows the "changed since you opened it" message when someone else saved
 * first. A save is live at once; Restore previous brings back the version before it. Leaving with
 * changes that were not saved asks first. Preview draws the unsaved values and stores nothing.
 */
export function SectionForm({
  edit: initial,
  uploadEnabled,
}: {
  edit: SectionEdit;
  uploadEnabled: boolean;
}) {
  const router = useRouter();
  const definition = SECTIONS[initial.id];
  const [edit, setEdit] = useState(initial);
  const [failure, setFailure] = useState<Extract<ContentActionResult, { success: false }> | null>(
    null,
  );
  const [restoring, setRestoring] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const form = useForm<FieldValues>({
    resolver: standardSchemaResolver(
      definition.schema as unknown as z.ZodType<FieldValues, FieldValues>,
    ),
    defaultValues: initial.content as FieldValues,
  });
  const {
    handleSubmit,
    reset,
    setError,
    control,
    formState: { isSubmitting },
  } = form;
  const values = useWatch({ control }) as unknown;
  const dirty = useUnsavedChangesGuard(edit.content, values);

  function fail(outcome: Extract<ContentActionResult, { success: false }>): void {
    for (const [path, messages] of Object.entries(outcome.fieldErrors ?? {})) {
      if (path !== "form" && messages[0]) setError(path, { type: "server", message: messages[0] });
    }
    setFailure(outcome);
    notify.error(outcome.message);
    setTimeout(() => document.getElementById(SUMMARY_ID)?.focus(), 0);
  }

  function succeed(
    outcome: Extract<ContentActionResult, { success: true }>,
    kind: "save" | "restore",
  ) {
    const unchanged = kind === "save" && outcome.edit.version === edit.version;
    setEdit(outcome.edit);
    reset(outcome.edit.content as FieldValues);
    if (unchanged) notify.info(NO_CHANGES_MESSAGE);
    else notify.success(kind === "save" ? PUBLISHED_MESSAGE : RESTORED_MESSAGE);
  }

  const onSubmit = handleSubmit(async (submitted) => {
    setFailure(null);
    const outcome = await saveSectionAction(
      definition.page,
      definition.section,
      edit.version,
      submitted,
    );
    if (outcome.success) succeed(outcome, "save");
    else fail(outcome);
  });

  async function restore(): Promise<void> {
    setFailure(null);
    setRestoring(true);
    try {
      const outcome = await restorePreviousSectionAction(
        definition.page,
        definition.section,
        edit.version,
      );
      if (outcome.success) succeed(outcome, "restore");
      else fail(outcome);
    } finally {
      setRestoring(false);
      setConfirmRestore(false);
    }
  }

  const pageTitle = pageTitleOf(edit.id);

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        <SectionEditorBar
          trail={pageTitle ? [pageTitle] : []}
          title={edit.label}
          liveHref={livePathOf(edit.id)}
          dirty={dirty}
          saving={isSubmitting}
          busy={restoring}
          canPreview={hasPreview(edit.id)}
          previewOpen={previewOpen}
          onTogglePreview={() => setPreviewOpen((open) => !open)}
          canRestore={edit.previous !== null}
          onRestore={() => setConfirmRestore(true)}
        />

        <div className="space-y-1">
          <p className="text-ink-600 text-sm">{edit.description}</p>
          <p className="text-ink-700 text-sm">
            {edit.isDefault ? (
              "Showing the original text. Nothing has been edited here yet."
            ) : (
              <>
                Version {edit.version}
                {edit.updatedAt ? (
                  <>
                    , saved <LocalTime value={edit.updatedAt} />
                  </>
                ) : null}
                .
              </>
            )}
            {edit.unreadable
              ? " The saved text can no longer be read, so the page shows the original. Saving replaces it."
              : ""}
          </p>
        </div>

        <div id={SUMMARY_ID} tabIndex={-1} aria-live="polite" className="outline-none">
          {failure ? (
            <Alert tone="danger" role="alert">
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <p>{failure.message}</p>
                {failure.code === "VERSION_CONFLICT" ? (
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
          ) : null}
        </div>

        {previewOpen && hasPreview(edit.id) ? (
          <SectionPreview id={edit.id} values={values} />
        ) : null}

        {SECTION_FIELDS[edit.id].map((spec, index) => (
          <FieldRenderer
            key={`${spec.kind}-${"name" in spec ? spec.name : index}`}
            spec={spec}
            uploadEnabled={uploadEnabled}
          />
        ))}
      </form>

      <RestorePreviousDialog
        open={confirmRestore}
        onOpenChange={setConfirmRestore}
        previous={edit.previous}
        hasUnsavedChanges={dirty}
        pending={restoring}
        onConfirm={() => void restore()}
      />
    </FormProvider>
  );
}
