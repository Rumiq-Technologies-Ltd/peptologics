"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormProvider, useForm, type FieldValues } from "react-hook-form";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import type { z } from "zod";
import { AlertCircleIcon, CheckCircle2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ContentActionResult } from "@/features/admin/content/actions/actionResult";
import {
  restorePreviousSectionAction,
  saveSectionAction,
} from "@/features/admin/content/actions/contentActions";
import type { SectionEdit } from "@/features/admin/content/types";
import { SECTIONS } from "@/features/content/constants/registry";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";

import { FieldRenderer } from "./ContentFields";
import { RestorePreviousButton } from "./RestorePreviousButton";
import { SECTION_FIELDS } from "./fields";

/** Focused after a failed save so a keyboard or screen-reader user lands on the message. */
const SUMMARY_ID = "content-form-summary";

/**
 * Edits one section. Validates with the same schema the server action re-checks, keeps the version
 * it was opened with, and shows the "changed since you opened it" message when someone else saved
 * first. A save is live at once; Restore previous brings back the version before it.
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
  const [result, setResult] = useState<ContentActionResult | null>(null);
  const [restoring, setRestoring] = useState(false);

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
    formState: { isSubmitting, isDirty },
  } = form;

  function show(outcome: ContentActionResult): void {
    setResult(outcome);
    setTimeout(() => document.getElementById(SUMMARY_ID)?.focus(), 0);
  }

  function apply(outcome: ContentActionResult): void {
    if (outcome.success) {
      setEdit(outcome.edit);
      reset(outcome.edit.content as FieldValues);
    } else {
      for (const [path, messages] of Object.entries(outcome.fieldErrors ?? {})) {
        if (path !== "form" && messages[0])
          setError(path, { type: "server", message: messages[0] });
      }
    }
    show(outcome);
  }

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    apply(await saveSectionAction(definition.page, definition.section, edit.version, values));
  });

  async function restore(): Promise<void> {
    setResult(null);
    setRestoring(true);
    try {
      apply(await restorePreviousSectionAction(definition.page, definition.section, edit.version));
    } finally {
      setRestoring(false);
    }
  }

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="space-y-6">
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

        <div id={SUMMARY_ID} tabIndex={-1} aria-live="polite" className="outline-none">
          {result ? (
            result.success ? (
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
                  {result.code === "VERSION_CONFLICT" ? (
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
            )
          ) : null}
        </div>

        {SECTION_FIELDS[edit.id].map((spec, index) => (
          <FieldRenderer
            key={`${spec.kind}-${"name" in spec ? spec.name : index}`}
            spec={spec}
            uploadEnabled={uploadEnabled}
          />
        ))}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={isSubmitting || restoring}>
            {isSubmitting ? "Saving…" : "Save and publish"}
          </Button>
          <RestorePreviousButton
            previous={edit.previous}
            hasUnsavedChanges={isDirty}
            pending={restoring}
            onConfirm={restore}
          />
        </div>
      </form>
    </FormProvider>
  );
}
