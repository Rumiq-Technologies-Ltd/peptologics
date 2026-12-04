"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { PauseCircleIcon } from "lucide-react";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { SettingsActionResult } from "@/features/admin/settings/actions/actionResult";
import { saveSettingsAction } from "@/features/admin/settings/actions/settingsActions";
import type { GroupEdit } from "@/features/admin/settings/types";
import { PAUSE_MESSAGE_MAX_LENGTH } from "@/features/settings/constants/defaults";
import { derivePause } from "@/features/settings/utils/resolveSettings";
import { pauseSchema, type PauseSettings } from "@/features/settings/validation/settings.schema";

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
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

const SUMMARY_ID = "settings-pause-summary";

/** ISO (UTC) → the value of a `datetime-local` input, in the viewer's own zone. */
export function toLocalInput(iso: string): string {
  if (iso === "") return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A `datetime-local` value (viewer's zone) → ISO UTC, so the server never guesses a zone. */
export function fromLocalInput(local: string): string {
  if (local === "") return "";
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function formFrom(content: PauseSettings): PauseSettings {
  return { ...content, ends_at: toLocalInput(content.ends_at) };
}

/**
 * C: pause inquiries. The site stays open; the inquiry and contact forms show the message and
 * send nothing. Turning it on asks for a confirm. It can switch itself off at an end time.
 */
export function PauseForm({ group: initial }: { group: GroupEdit<"pause"> }) {
  const [group, setGroup] = useState(initial);
  const [baseline, setBaseline] = useState(() => formFrom(initial.content));
  const [result, setResult] = useState<SettingsActionResult | null>(null);
  const [pending, setPending] = useState<PauseSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const form = useForm<PauseSettings>({
    resolver: standardSchemaResolver(pauseSchema),
    defaultValues: formFrom(initial.content),
  });
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors },
  } = form;

  const active = derivePause(group.content, new Date()).active;
  const values = useWatch({ control });
  const enabled = values.enabled;
  const changed = useUnsavedChangesGuard(baseline, values);

  async function send(values: PauseSettings, confirmed: boolean): Promise<void> {
    setSaving(true);
    try {
      const outcome = await saveSettingsAction(
        "pause",
        group.version,
        { ...values, ends_at: fromLocalInput(values.ends_at) },
        confirmed,
      );
      setPending(null);
      if (outcome.success) {
        const saved = outcome.group as GroupEdit<"pause">;
        setGroup(saved);
        setBaseline(formFrom(saved.content));
        reset(formFrom(saved.content));
      } else {
        for (const [path, message] of serverFieldErrors(outcome)) {
          setError(path as keyof PauseSettings, { type: "server", message });
        }
      }
      setResult(outcome);
      reportOutcome(outcome);
      if (!outcome.success) focusSoon(SUMMARY_ID);
    } finally {
      setSaving(false);
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    // Turning it on is the step that stops inquiries: confirm first.
    if (values.enabled && !active) {
      setPending(values);
      return;
    }
    await send(values, false);
  });

  return (
    <SettingsCard
      id="settings-pause"
      title="Pause inquiries"
      description="Use this for holidays or when nobody can answer. The site, the cart and browsing keep working; the inquiry and contact forms show your message and send nothing."
    >
      {active ? (
        <Alert tone="warning" role="status">
          <PauseCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            <strong>Inquiries are paused</strong>{" "}
            {group.content.ends_at ? (
              <>
                until <LocalTime value={group.content.ends_at} />.
              </>
            ) : (
              "until you switch the pause off."
            )}
          </p>
        </Alert>
      ) : (
        <p className="text-sm font-semibold" role="status">
          Inquiries are on.
        </p>
      )}
      <SavedStatus group={group} />
      <ResultNote result={result} id={SUMMARY_ID} />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <div className="flex items-center gap-3">
              <Switch id="pause-enabled" checked={field.value} onCheckedChange={field.onChange} />
              <Label htmlFor="pause-enabled">Pause inquiries</Label>
            </div>
          )}
        />
        <Field
          id="pause-message"
          label="Message visitors see"
          hint={`Shown in place of both forms. Up to ${PAUSE_MESSAGE_MAX_LENGTH} characters. Required while the pause is on.`}
          error={errors.message?.message}
        >
          <Textarea
            id="pause-message"
            rows={3}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby="pause-message-hint"
            {...register("message")}
          />
        </Field>
        <Field
          id="pause-ends-at"
          label="Switch back on by itself at (optional)"
          hint="In your own time zone. Leave empty to keep the pause on until you switch it off. It ends within about a minute of this time, with no save needed."
          error={errors.ends_at?.message}
        >
          <Input
            id="pause-ends-at"
            type="datetime-local"
            aria-invalid={errors.ends_at ? true : undefined}
            aria-describedby="pause-ends-at-hint"
            {...register("ends_at")}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving}>
            <PendingLabel
              pending={saving}
              idle={enabled && !active ? "Save and pause inquiries" : "Save"}
              busy="Saving…"
            />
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
        title="Pause inquiries?"
        description="Visitors will not be able to send an inquiry or a contact message until the pause ends."
        lines={
          pending
            ? [
                pending.ends_at
                  ? `Ends ${new Date(pending.ends_at).toLocaleString()}`
                  : "Stays on until you switch it off",
              ]
            : []
        }
        warnings={[
          "Anyone who tries to send gets your message instead. Their cart is kept in their browser.",
        ]}
        confirmLabel="Pause inquiries"
        busy={saving}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && void send(pending, true)}
      />
    </SettingsCard>
  );
}
