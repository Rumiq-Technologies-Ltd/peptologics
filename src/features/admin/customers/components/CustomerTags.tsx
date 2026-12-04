"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { XIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/features/admin/components/Field";
import { saveCustomerTagsAction } from "@/features/admin/customers/actions/customerActions";
import {
  MAX_CUSTOMER_TAGS,
  MAX_TAG_LENGTH,
  tagSchema,
} from "@/features/admin/customers/validation/customer.schema";
import { notify } from "@/features/admin/utils/notify";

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
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(next: string[]): void {
    setProblem(null);
    startTransition(async () => {
      const result = await saveCustomerTagsAction(customerId, version, next);
      if (result.success) {
        notify.success(result.message);
        setDraft("");
      } else {
        notify.error(result.message);
      }
      if (result.success || result.code === "VERSION_CONFLICT") router.refresh();
    });
  }

  function add(): void {
    const parsed = tagSchema.safeParse(draft);
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check the tag.");
      return;
    }
    if (tags.includes(parsed.data)) {
      setProblem("That tag is already on this customer.");
      return;
    }
    save([...tags, parsed.data]);
  }

  return (
    <section
      className="border-ink-200 rounded-xl border bg-white p-5"
      aria-labelledby="customer-tags"
    >
      <h2 id="customer-tags" className="admin-card-title">
        Tags
      </h2>
      <p className="admin-hint mt-1">
        Up to {MAX_CUSTOMER_TAGS} tags of {MAX_TAG_LENGTH} characters. The customers list can be
        filtered by tag.
      </p>

      {tags.length === 0 ? (
        <p className="text-ink-600 mt-3 text-sm">No tags yet.</p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          <AnimatePresence initial={false}>
            {tags.map((tag) => (
              <m.li
                key={tag}
                layout="position"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <Badge variant="secondary" className="gap-1">
                  {tag}
                  <button
                    type="button"
                    className="hover:text-ink-950 focus-visible:ring-ring rounded-full focus-visible:ring-2 focus-visible:outline-none"
                    aria-label={`Remove the tag ${tag}`}
                    disabled={pending}
                    onClick={() => save(tags.filter((existing) => existing !== tag))}
                  >
                    <XIcon className="size-3" aria-hidden="true" />
                  </button>
                </Badge>
              </m.li>
            ))}
          </AnimatePresence>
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
          <Field id={fieldId} label="Add a tag" error={problem ?? undefined}>
            <Input
              id={fieldId}
              value={draft}
              maxLength={MAX_TAG_LENGTH}
              onChange={(event) => setDraft(event.target.value)}
              disabled={pending || tags.length >= MAX_CUSTOMER_TAGS}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? `${fieldId}-error` : undefined}
            />
          </Field>
        </div>
        <Button
          type="submit"
          disabled={pending || draft.trim() === "" || tags.length >= MAX_CUSTOMER_TAGS}
        >
          Add
        </Button>
      </form>
    </section>
  );
}
