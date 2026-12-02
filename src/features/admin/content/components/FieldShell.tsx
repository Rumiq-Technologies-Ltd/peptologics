import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";

/** Label, hint and error around one input, wired for screen readers. */
export function FieldShell({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-ink-600 text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The DOM id for a form path such as `steps.0.title`. */
export function fieldId(path: string): string {
  return `content-${path.replace(/\./g, "-")}`;
}
