"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SettingsActionResult } from "@/features/admin/settings/actions/actionResult";
import {
  previewComplianceChangeAction,
  saveSettingsAction,
} from "@/features/admin/settings/actions/settingsActions";
import type { CompliancePreview, GroupEdit } from "@/features/admin/settings/types";
import { MINIMUM_AGE_LIMITS, REMINDER_DAYS_LIMITS } from "@/features/settings/constants/defaults";
import {
  complianceInputSchema,
  type ComplianceInput,
} from "@/features/settings/validation/settings.schema";

import {
  ConfirmDialog,
  focusSoon,
  reportOutcome,
  ResultNote,
  SavedStatus,
  serverFieldErrors,
  SettingsCard,
} from "./SettingsParts";
import { Field } from "@/features/admin/components/Field";
import { useUnsavedChangesGuard } from "@/features/admin/hooks/useUnsavedChangesGuard";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

const SUMMARY_ID = "settings-compliance-summary";

function inputFrom(group: GroupEdit<"compliance">): ComplianceInput {
  return {
    minimum_age: group.content.minimum_age,
    reminder_days: group.content.reminder_days,
  };
}

/**
 * Compliance values: the minimum age in the gate, and how long a visitor's research-use answer
 * is remembered. Saving first asks the server what the change affects and shows it in a warning
 * the Owner must confirm.
 */
export function ComplianceForm({ group: initial }: { group: GroupEdit<"compliance"> }) {
  const [group, setGroup] = useState(initial);
  const [baseline, setBaseline] = useState(() => inputFrom(initial));
  const [result, setResult] = useState<SettingsActionResult | null>(null);
  const [pending, setPending] = useState<{
    values: ComplianceInput;
    preview: CompliancePreview;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<ComplianceInput>({
    resolver: standardSchemaResolver(complianceInputSchema),
    defaultValues: inputFrom(initial),
  });
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors },
  } = form;
  const changed = useUnsavedChangesGuard(baseline, useWatch({ control }));

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    setBusy(true);
    try {
      const outcome = await previewComplianceChangeAction(values);
      if (!outcome.success) {
        for (const [path, message] of serverFieldErrors(outcome)) {
          setError(path as keyof ComplianceInput, { type: "server", message });
        }
        setResult(outcome);
        reportOutcome(outcome);
        focusSoon(SUMMARY_ID);
        return;
      }
      if (outcome.preview.changes.length === 0) {
        reportOutcome({ success: true, message: "Nothing to save: no changes." });
        return;
      }
      setPending({ values, preview: outcome.preview });
    } finally {
      setBusy(false);
    }
  });

  async function confirm(): Promise<void> {
    if (!pending) return;
    setBusy(true);
    try {
      const outcome = await saveSettingsAction("compliance", group.version, pending.values, true);
      setPending(null);
      if (outcome.success) {
        const saved = outcome.group as GroupEdit<"compliance">;
        setGroup(saved);
        setBaseline(inputFrom(saved));
        reset(inputFrom(saved));
      }
      setResult(outcome);
      reportOutcome(outcome);
      if (!outcome.success) focusSoon(SUMMARY_ID);
    } finally {
      setBusy(false);
    }
  }

  const preview = pending?.preview;
  const warnings = preview
    ? [
        "This changes the age and reminder shown to every visitor, the age wording on the legal pages that follow the setting, and the not-eligible page. It is a compliance decision: be sure of the number.",
        preview.asksVisitorsAgain
          ? "Changing the minimum age makes every visitor confirm again, including people who already confirmed."
          : "Visitors who already confirmed are not asked again; the new period applies to their next reminder.",
        ...(preview.staleLegalPages.length > 0
          ? [
              `These legal pages were edited in Content and still contain the old age. Their text must be updated by hand: ${preview.staleLegalPages.join(", ")}.`,
            ]
          : []),
      ]
    : [];

  return (
    <SettingsCard
      id="settings-compliance"
      title="Compliance"
      description="The minimum age and how long a visitor's research-use answer is remembered. Changing these is a compliance decision, so you are asked to confirm."
    >
      <SavedStatus group={group} />
      <ResultNote result={result} id={SUMMARY_ID} />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field
          id="compliance-age"
          label="Minimum age"
          hint={`A whole number from ${MINIMUM_AGE_LIMITS.min} to ${MINIMUM_AGE_LIMITS.max}. Shown in the age gate and in the legal pages that follow this setting.`}
          error={errors.minimum_age?.message}
        >
          <Input
            id="compliance-age"
            type="number"
            inputMode="numeric"
            aria-invalid={errors.minimum_age ? true : undefined}
            aria-describedby="compliance-age-hint"
            {...register("minimum_age", { valueAsNumber: true })}
          />
        </Field>
        <Field
          id="compliance-days"
          label="Research-use reminder, in days"
          hint={`A whole number from ${REMINDER_DAYS_LIMITS.min} to ${REMINDER_DAYS_LIMITS.max}. A visitor who confirmed is asked again after this many days.`}
          error={errors.reminder_days?.message}
        >
          <Input
            id="compliance-days"
            type="number"
            inputMode="numeric"
            aria-invalid={errors.reminder_days ? true : undefined}
            aria-describedby="compliance-days-hint"
            {...register("reminder_days", { valueAsNumber: true })}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>
            <PendingLabel pending={busy && !pending} idle="Review and save" busy="Checking…" />
          </Button>
          {changed ? (
            <>
              <span className="text-warning text-xs font-medium">Unsaved changes</span>
              <Button type="button" variant="ghost" onClick={() => reset(baseline)}>
                Discard
              </Button>
            </>
          ) : null}
        </div>
      </form>
      <ConfirmDialog
        open={pending !== null}
        title="Change compliance settings?"
        description="Check what this affects before you confirm."
        lines={preview?.changes ?? []}
        warnings={warnings}
        confirmLabel="Confirm and save"
        busy={busy}
        onCancel={() => setPending(null)}
        onConfirm={confirm}
      />
    </SettingsCard>
  );
}
