"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { SettingsActionResult } from "@/features/admin/settings/actions/actionResult";
import { saveSettingsAction } from "@/features/admin/settings/actions/settingsActions";
import type { GroupEdit } from "@/features/admin/settings/types";
import {
  ADDRESS_MAX_LINES,
  PHONE_MAX_LENGTH,
  REPLY_TIME_MAX_LENGTH,
} from "@/features/settings/constants/defaults";
import { storeSchema, type StoreSettings } from "@/features/settings/validation/settings.schema";

import {
  focusSoon,
  reportOutcome,
  ResultNote,
  SavedStatus,
  serverFieldErrors,
  SettingsCard,
} from "./SettingsParts";
import { Field } from "@/features/admin/components/Field";
import { StickySaveBar } from "@/features/admin/components/StickySaveBar";
import { useUnsavedChangesGuard } from "@/features/admin/hooks/useUnsavedChangesGuard";

const SUMMARY_ID = "settings-store-summary";
const FORM_ID = "settings-store-form";

/** A: the details shown on the site. An empty field shows nothing (no empty labels). */
export function StoreDetailsForm({
  group: initial,
  fallbackEmail,
}: {
  group: GroupEdit<"store">;
  /** The Amplify address shown when the contact email is left empty. */
  fallbackEmail: string | null;
}) {
  const [group, setGroup] = useState(initial);
  const [baseline, setBaseline] = useState(initial.content);
  const [result, setResult] = useState<SettingsActionResult | null>(null);
  const form = useForm<StoreSettings>({
    resolver: standardSchemaResolver(storeSchema),
    defaultValues: initial.content,
  });
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = form;
  const changed = useUnsavedChangesGuard(baseline, useWatch({ control }));

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    const outcome = await saveSettingsAction("store", group.version, values, false);
    if (outcome.success) {
      const saved = outcome.group as GroupEdit<"store">;
      setGroup(saved);
      setBaseline(saved.content);
      reset(saved.content);
    } else {
      for (const [path, message] of serverFieldErrors(outcome)) {
        setError(path as keyof StoreSettings, { type: "server", message });
      }
    }
    setResult(outcome);
    reportOutcome(outcome);
    if (!outcome.success) focusSoon(SUMMARY_ID);
  });

  // What visitors see now: the saved address, else the one set up for this site.
  const savedEmail = group.content.contact_email?.trim() ?? "";
  const emailInUse = savedEmail || fallbackEmail;

  const invalid = (name: keyof StoreSettings) => (errors[name] ? true : undefined);

  return (
    <SettingsCard
      id="settings-store"
      title="Store details"
      description="What visitors see in the footer, on the contact page and in emails. Anything left empty is simply not shown."
    >
      <SavedStatus group={group} />
      <ResultNote result={result} id={SUMMARY_ID} />
      <form id={FORM_ID} onSubmit={onSubmit} noValidate className="space-y-5">
        <Field
          id="store-contact-email"
          label="Contact email shown on the site"
          hint={[
            emailInUse ? `Currently used on the site: ${emailInUse}.` : null,
            fallbackEmail
              ? "Leave empty to keep using the address set up for this site."
              : "Shown in the footer, on the contact page and as the reply address in confirmation emails.",
          ]
            .filter(Boolean)
            .join(" ")}
          error={errors.contact_email?.message}
        >
          <Input
            id="store-contact-email"
            type="email"
            autoComplete="off"
            placeholder={emailInUse ?? undefined}
            aria-invalid={invalid("contact_email")}
            aria-describedby="store-contact-email-hint"
            {...register("contact_email")}
          />
        </Field>
        <Field
          id="store-phone"
          label="Phone number (optional)"
          hint={`Digits, spaces, + - and ( ) only, up to ${PHONE_MAX_LENGTH} characters.`}
          error={errors.phone?.message}
        >
          <Input
            id="store-phone"
            type="tel"
            autoComplete="off"
            aria-invalid={invalid("phone")}
            aria-describedby="store-phone-hint"
            {...register("phone")}
          />
        </Field>
        <Field
          id="store-address"
          label="Business address (optional)"
          hint={`Plain text, up to ${ADDRESS_MAX_LINES} lines and 200 characters. Shown exactly as typed.`}
          error={errors.address?.message}
        >
          <Textarea
            id="store-address"
            rows={4}
            aria-invalid={invalid("address")}
            aria-describedby="store-address-hint"
            {...register("address")}
          />
        </Field>
        <Field
          id="store-reply-time"
          label="Reply-time promise (optional)"
          hint={`For example "We reply within 1 business day." When filled it replaces the built-in "within 24 hours" wording. Up to ${REPLY_TIME_MAX_LENGTH} characters.`}
          error={errors.reply_time_note?.message}
        >
          <Input
            id="store-reply-time"
            autoComplete="off"
            aria-invalid={invalid("reply_time_note")}
            aria-describedby="store-reply-time-hint"
            {...register("reply_time_note")}
          />
        </Field>
        <StickySaveBar
          dirty={changed}
          saving={isSubmitting}
          formId={FORM_ID}
          saveLabel="Save store details"
          onDiscard={() => reset(baseline)}
        />
      </form>
    </SettingsCard>
  );
}
