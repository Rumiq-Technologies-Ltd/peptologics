"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { SettingsActionResult } from "@/features/admin/settings/actions/actionResult";
import {
  saveSettingsAction,
  sendTestEmailAction,
} from "@/features/admin/settings/actions/settingsActions";
import type { GroupEdit, TestEmailOutcome } from "@/features/admin/settings/types";
import {
  MAX_RECIPIENTS,
  RECIPIENT_TEST_VALID_MINUTES,
} from "@/features/settings/constants/defaults";
import { recipientsSchema } from "@/features/settings/validation/settings.schema";

import { ConfirmDialog, focusSoon, ResultNote, SavedStatus, SettingsCard } from "./SettingsParts";
import { Field } from "@/features/admin/components/Field";

const SUMMARY_ID = "settings-recipients-summary";

/** One address per line → the trimmed, non-empty list. */
export function parseAddressLines(text: string): string[] {
  return text
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * B: who receives new-inquiry and contact-form emails. A test email must be accepted for exactly
 * this list before it can be saved, and saving asks for a confirm.
 */
export function RecipientsForm({
  group: initial,
  fallbackRecipients,
  emailOn,
}: {
  group: GroupEdit<"recipients">;
  /** The addresses the site uses when none are saved here (the Amplify value). */
  fallbackRecipients: string[];
  emailOn: boolean;
}) {
  const [group, setGroup] = useState(initial);
  const [text, setText] = useState(initial.content.addresses.join("\n"));
  const [testedList, setTestedList] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [result, setResult] = useState<SettingsActionResult | null>(null);
  const [testResult, setTestResult] = useState<TestEmailOutcome | null>(null);
  const [testing, setTesting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const addresses = parseAddressLines(text);
  const key = addresses.map((a) => a.toLowerCase()).join("\n");
  const unchanged = key === group.content.addresses.map((a) => a.toLowerCase()).join("\n");
  const tested = testedList === key;

  function validate(): boolean {
    const parsed = recipientsSchema.safeParse({ addresses });
    setFieldError(parsed.success ? undefined : parsed.error.issues[0]?.message);
    return parsed.success;
  }

  async function sendTest(): Promise<void> {
    setResult(null);
    setTestResult(null);
    if (!validate()) return;
    setTesting(true);
    try {
      const outcome = await sendTestEmailAction({ addresses });
      setTestResult(outcome);
      if (outcome.status === "sent") setTestedList(key);
    } finally {
      setTesting(false);
      focusSoon(SUMMARY_ID);
    }
  }

  function askToSave(): void {
    setResult(null);
    if (validate()) setConfirming(true);
  }

  async function save(): Promise<void> {
    setSaving(true);
    try {
      const outcome = await saveSettingsAction("recipients", group.version, { addresses }, true);
      setConfirming(false);
      if (outcome.success) {
        const saved = outcome.group as GroupEdit<"recipients">;
        setGroup(saved);
        setText(saved.content.addresses.join("\n"));
        setTestedList(null);
        setTestResult(null);
      } else {
        setFieldError(outcome.fieldErrors?.addresses?.[0]);
      }
      setResult(outcome);
      focusSoon(SUMMARY_ID);
    } finally {
      setSaving(false);
    }
  }

  const testNote = testResult ? (
    <p
      role={testResult.status === "sent" ? "status" : "alert"}
      className={
        testResult.status === "sent"
          ? "rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900"
          : "rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
      }
    >
      {testResult.message}
    </p>
  ) : null;

  return (
    <SettingsCard
      id="settings-recipients"
      title="Email recipients"
      description={`Who receives the email for each new inquiry and contact-form message. Between 1 and ${MAX_RECIPIENTS} addresses. The sending address is fixed and not changed here.`}
    >
      <SavedStatus group={group} />
      <p className="text-ink-700 text-sm">
        {group.isDefault || group.content.addresses.length === 0
          ? `Using the addresses set up for this site${fallbackRecipients.length === 0 ? ": none, so email is off here." : `: ${fallbackRecipients.join(", ")}.`}`
          : "If this list is ever empty or cannot be read, the addresses set up for this site are used, so an inquiry never goes nowhere."}
      </p>
      <ResultNote result={result} id={SUMMARY_ID} />
      {testNote}
      <div className="space-y-5">
        <Field
          id="recipients-text"
          label="Addresses, one per line"
          hint={`Send a test email first. A list can only be saved after SES accepted a test email for exactly this list, and the test is valid for ${RECIPIENT_TEST_VALID_MINUTES} minutes. Accepted is not the same as delivered: check the inbox.`}
          error={fieldError}
        >
          <Textarea
            id="recipients-text"
            rows={5}
            value={text}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby="recipients-text-hint"
            onChange={(event) => {
              setText(event.target.value);
              setFieldError(undefined);
            }}
          />
        </Field>
        {!emailOn ? (
          <p className="text-ink-700 text-sm">
            Email is off on this site, so a test email cannot be sent here and a new list cannot be
            saved here.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" disabled={testing} onClick={sendTest}>
            {testing ? "Sending…" : "Send test email"}
          </Button>
          <Button type="button" disabled={!tested || unchanged || saving} onClick={askToSave}>
            Save recipients
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={confirming}
        title="Change who receives inquiries?"
        description="From now on new inquiries and contact-form messages are emailed to this list only."
        lines={addresses}
        warnings={[
          "If none of these inboxes is read, inquiries will be saved but nobody will be told. Check that the test email arrived.",
        ]}
        confirmLabel="Save recipients"
        busy={saving}
        onCancel={() => setConfirming(false)}
        onConfirm={save}
      />
    </SettingsCard>
  );
}
