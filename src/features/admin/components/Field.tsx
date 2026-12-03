import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";

interface FieldProps {
  /** The id of the input inside; the label, hint and error are wired to it. */
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

/**
 * Label, hint and error around one input. The one `Field` for every admin form (it replaces
 * the content FieldShell and the copies in Settings, Discounts and Products). The input should
 * set `aria-describedby` to `${id}-hint` / `${id}-error` when they are shown.
 */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="admin-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-danger text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
