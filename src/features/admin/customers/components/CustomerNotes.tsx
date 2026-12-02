"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { saveCustomerNotesAction } from "@/features/admin/customers/actions/customerActions";
import { MAX_CUSTOMER_NOTES_LENGTH } from "@/features/admin/customers/validation/customer.schema";
import { cn } from "@/utils/cn";

interface CustomerNotesProps {
  customerId: string;
  version: number;
  notes: string | null;
}

/** Staff-only note on a customer: one plain-text note, saved as a whole. Never shown to the customer. */
export function CustomerNotes({ customerId, version, notes }: CustomerNotesProps) {
  const router = useRouter();
  const fieldId = useId();
  const [body, setBody] = useState(notes ?? "");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function save(): void {
    setMessage(null);
    startTransition(async () => {
      const result = await saveCustomerNotesAction(customerId, version, body);
      setMessage({ ok: result.success, text: result.message });
      if (result.success || (!result.success && result.code === "VERSION_CONFLICT")) {
        router.refresh();
      }
    });
  }

  return (
    <section
      className="border-ink-200 rounded-lg border bg-white p-5"
      aria-labelledby="customer-notes"
    >
      <h2 id="customer-notes" className="text-ink-950 text-base font-semibold">
        Staff notes
      </h2>
      <p className="text-ink-600 mt-1 text-xs">
        Only staff can see this. It is never shown to the customer or sent by email. Plain text.
      </p>

      <label htmlFor={fieldId} className="mt-3 block text-sm font-medium">
        Note
      </label>
      <Textarea
        id={fieldId}
        className="mt-1 bg-white dark:bg-white"
        value={body}
        maxLength={MAX_CUSTOMER_NOTES_LENGTH}
        onChange={(event) => setBody(event.target.value)}
        disabled={pending}
        aria-describedby={`${fieldId}-count`}
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span id={`${fieldId}-count`} className="text-ink-600 text-xs">
          {body.length} / {MAX_CUSTOMER_NOTES_LENGTH}
        </span>
        <Button onClick={save} disabled={pending || body === (notes ?? "")}>
          {pending ? "Saving…" : "Save note"}
        </Button>
      </div>
      <p
        role="status"
        aria-live="polite"
        className={cn("mt-2 min-h-5 text-sm", message && !message.ok && "text-red-700")}
      >
        {message?.text}
      </p>
    </section>
  );
}
