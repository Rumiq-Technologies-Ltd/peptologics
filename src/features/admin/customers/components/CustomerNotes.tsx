"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/features/admin/components/Field";
import { saveCustomerNotesAction } from "@/features/admin/customers/actions/customerActions";
import { MAX_CUSTOMER_NOTES_LENGTH } from "@/features/admin/customers/validation/customer.schema";
import { useUnsavedChangesGuard } from "@/features/admin/hooks/useUnsavedChangesGuard";
import { notify } from "@/features/admin/utils/notify";
import { PendingLabel } from "@/features/admin/components/PendingLabel";
import { UnsavedMarker } from "@/features/admin/components/UnsavedMarker";

interface CustomerNotesProps {
  customerId: string;
  version: number;
  notes: string | null;
}

/**
 * Staff-only note on a customer: one plain-text note, saved as a whole with an explicit Save.
 * Leaving the page with an unsaved note asks first. Never shown to the customer.
 */
export function CustomerNotes({ customerId, version, notes }: CustomerNotesProps) {
  const router = useRouter();
  const fieldId = useId();
  const [body, setBody] = useState(notes ?? "");
  const [pending, startTransition] = useTransition();
  const changed = useUnsavedChangesGuard(notes ?? "", body);

  function save(): void {
    startTransition(async () => {
      const result = await saveCustomerNotesAction(customerId, version, body);
      if (result.success) notify.success(result.message);
      else notify.error(result.message);
      if (result.success || result.code === "VERSION_CONFLICT") router.refresh();
    });
  }

  return (
    <section
      className="border-ink-200 rounded-xl border bg-white p-5"
      aria-labelledby="customer-notes"
    >
      <h2 id="customer-notes" className="admin-card-title">
        Staff notes
      </h2>
      <p className="admin-hint mt-1">
        Only staff can see this. It is never shown to the customer or sent by email. Plain text.
      </p>

      <div className="mt-3">
        <Field id={fieldId} label="Note">
          <Textarea
            id={fieldId}
            value={body}
            maxLength={MAX_CUSTOMER_NOTES_LENGTH}
            onChange={(event) => setBody(event.target.value)}
            disabled={pending}
            aria-describedby={`${fieldId}-count`}
          />
        </Field>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <span id={`${fieldId}-count`} className="text-ink-600 text-xs">
          {body.length} / {MAX_CUSTOMER_NOTES_LENGTH}
          <UnsavedMarker show={changed} className="ml-2">
            Unsaved
          </UnsavedMarker>
        </span>
        <Button onClick={save} disabled={pending || !changed}>
          <PendingLabel pending={pending} idle="Save note" busy="Saving…" />
        </Button>
      </div>
    </section>
  );
}
