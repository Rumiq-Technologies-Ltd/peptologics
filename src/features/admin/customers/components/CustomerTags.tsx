"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { XIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveCustomerTagsAction } from "@/features/admin/customers/actions/customerActions";
import {
  MAX_CUSTOMER_TAGS,
  MAX_TAG_LENGTH,
  tagSchema,
} from "@/features/admin/customers/validation/customer.schema";
import { cn } from "@/utils/cn";

interface CustomerTagsProps {
  customerId: string;
  version: number;
  tags: string[];
}

/** Short free tags (for example "wholesale", "repeat"). Each add or remove saves at once. */
export function CustomerTags({ customerId, version, tags }: CustomerTagsProps) {
  const router = useRouter();
  const fieldId = useId();
  const [draft, setDraft] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function save(next: string[]): void {
    setMessage(null);
    startTransition(async () => {
      const result = await saveCustomerTagsAction(customerId, version, next);
      setMessage({ ok: result.success, text: result.message });
      if (result.success) setDraft("");
      if (result.success || result.code === "VERSION_CONFLICT") router.refresh();
    });
  }

  function add(): void {
    const parsed = tagSchema.safeParse(draft);
    if (!parsed.success) {
      setMessage({ ok: false, text: parsed.error.issues[0]?.message ?? "Check the tag." });
      return;
    }
    if (tags.includes(parsed.data)) {
      setMessage({ ok: false, text: "That tag is already on this customer." });
      return;
    }
    save([...tags, parsed.data]);
  }

  return (
    <section
      className="border-ink-200 rounded-lg border bg-white p-5"
      aria-labelledby="customer-tags"
    >
      <h2 id="customer-tags" className="text-ink-950 text-base font-semibold">
        Tags
      </h2>
      <p className="text-ink-600 mt-1 text-xs">
        Up to {MAX_CUSTOMER_TAGS} tags of {MAX_TAG_LENGTH} characters. The customers list can be
        filtered by tag.
      </p>

      {tags.length === 0 ? (
        <p className="text-ink-600 mt-3 text-sm">No tags yet.</p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag}>
              <Badge variant="outline" className="gap-1">
                {tag}
                <button
                  type="button"
                  className="hover:text-red-700"
                  aria-label={`Remove the tag ${tag}`}
                  disabled={pending}
                  onClick={() => save(tags.filter((existing) => existing !== tag))}
                >
                  <XIcon className="size-3" aria-hidden="true" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-4 flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <div className="flex-1">
          <label htmlFor={fieldId} className="block text-sm font-medium">
            Add a tag
          </label>
          <Input
            id={fieldId}
            className="mt-1 bg-white dark:bg-white"
            value={draft}
            maxLength={MAX_TAG_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            disabled={pending || tags.length >= MAX_CUSTOMER_TAGS}
          />
        </div>
        <Button
          type="submit"
          disabled={pending || draft.trim() === "" || tags.length >= MAX_CUSTOMER_TAGS}
        >
          Add
        </Button>
      </form>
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
