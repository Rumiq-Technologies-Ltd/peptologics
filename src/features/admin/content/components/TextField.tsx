"use client";

import { get, useFormContext } from "react-hook-form";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { Field } from "@/features/admin/components/Field";

import { fieldId } from "./FieldShell";

/** The error message at a path, if any. */
export function useFieldError(path: string): string | undefined {
  const {
    formState: { errors },
  } = useFormContext();
  const error = get(errors, path) as { message?: string; root?: { message?: string } } | undefined;
  return error?.message ?? error?.root?.message;
}

export function TextField({
  path,
  label,
  hint,
  multiline,
}: {
  path: string;
  label: string;
  hint?: string;
  multiline?: boolean;
}) {
  const { register } = useFormContext();
  const id = fieldId(path);
  const error = useFieldError(path);
  const props = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby":
      [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") ||
      undefined,
    ...register(path),
  };

  return (
    <Field id={id} label={label} hint={hint} error={error}>
      {multiline ? <Textarea rows={3} {...props} /> : <Input {...props} />}
    </Field>
  );
}
