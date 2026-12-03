"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RelativeTime } from "@/features/admin/components/RelativeTime";
import { notify } from "@/features/admin/utils/notify";
import { addOrderNoteAction } from "@/features/admin/orders/actions/orderActions";
import type { AdminOrderNote } from "@/features/admin/orders/types";
import { MAX_NOTE_LENGTH } from "@/features/admin/orders/validation/order.schema";
import { cn } from "@/utils/cn";

const ROLE_LABELS = { owner: "Owner", editor: "Editor" } as const;

interface OrderNotesProps {
  orderId: string;
  notes: AdminOrderNote[];
}

/** Up to two letters from the part of the email before the "@": "ada.lovelace" gives "AL". */
export function initialsOf(email: string): string {
  const parts =
    email
      .split("@")[0]
      ?.split(/[^a-z0-9]+/i)
      .filter(Boolean) ?? [];
  const letters =
    parts.length > 1 ? `${parts[0]![0]}${parts[1]![0]}` : (parts[0]?.slice(0, 2) ?? "?");
  return letters.toUpperCase();
}

/**
 * Staff-only notes as a timeline, oldest at the top and the newest just above the composer.
 * Each shows who wrote it and when; none can be edited or deleted.
 */
export function OrderNotes({ orderId, notes }: OrderNotesProps) {
  const router = useRouter();
  const fieldId = useId();
  const [body, setBody] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const ordered = [...notes].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  function add(): void {
    setError(null);
    startTransition(async () => {
      const result = await addOrderNoteAction(orderId, body);
      if (result.success) {
        setBody("");
        notify.success(result.message);
        router.refresh();
        return;
      }
      setError(result.message);
    });
  }

  return (
    <section
      className="border-ink-200 rounded-lg border bg-white p-5"
      aria-labelledby="order-notes"
    >
      <h2 id="order-notes" className="admin-card-title">
        Staff notes
      </h2>
      <p className="text-ink-600 mt-1 text-xs">
        Only staff can see these. They are never shown to the customer or sent by email, and they
        cannot be edited or deleted.
      </p>

      {ordered.length === 0 ? (
        <p className="text-ink-600 mt-4 text-sm">No notes yet.</p>
      ) : (
        <ol className="mt-4 space-y-4">
          {ordered.map((note) => (
            <li key={note.id} className="flex gap-3">
              <span
                aria-hidden="true"
                className="bg-brand-50 text-brand-800 flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
              >
                {initialsOf(note.authorEmail)}
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-ink-600 text-xs break-words">
                  <span className="text-ink-950 font-medium">{note.authorEmail}</span> ·{" "}
                  {ROLE_LABELS[note.authorRole]} · <RelativeTime value={note.createdAt} />
                </p>
                <p className="mt-1 break-words whitespace-pre-wrap">{note.body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}

      <div className="border-ink-100 mt-5 border-t pt-4">
        <label htmlFor={fieldId} className="block text-sm font-medium">
          Add a note
        </label>
        <Textarea
          id={fieldId}
          className="mt-1"
          value={body}
          maxLength={MAX_NOTE_LENGTH}
          onChange={(event) => setBody(event.target.value)}
          disabled={pending}
          aria-describedby={`${fieldId}-count`}
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span id={`${fieldId}-count`} className="text-ink-600 text-xs">
            {body.length} / {MAX_NOTE_LENGTH}
          </span>
          <Button onClick={add} disabled={pending || body.trim().length === 0}>
            {pending ? "Adding…" : "Add note"}
          </Button>
        </div>
        <p
          role="status"
          aria-live="polite"
          className={cn("mt-2 min-h-5 text-sm", error && "text-danger")}
        >
          {error}
        </p>
      </div>
    </section>
  );
}
