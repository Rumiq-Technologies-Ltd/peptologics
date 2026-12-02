"use client";

import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import { ListControls } from "./ListControls";
import { TextField, useFieldError } from "./TextField";

/** What a new block starts as. */
const NEW_BLOCKS = {
  heading: { type: "heading", text: "" },
  paragraph: { type: "paragraph", lead: "", text: "" },
  list: { type: "list", ordered: false, items: [{ lead: "", text: "" }] },
} as const;

const BLOCK_NAMES = { heading: "Heading", paragraph: "Paragraph", list: "List" } as const;

type BlockType = keyof typeof NEW_BLOCKS;

function ListItems({ path }: { path: string }) {
  const { control } = useFormContext();
  const { fields, append, remove, move } = useFieldArray({ control, name: `${path}.items` });
  const error = useFieldError(`${path}.items`);

  return (
    <div className="space-y-3">
      {fields.map((field, index) => (
        <div key={field.id} className="border-ink-200 space-y-2 rounded-md border p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Item {index + 1}</p>
            <ListControls
              name={`item ${index + 1}`}
              index={index}
              count={fields.length}
              canRemove={fields.length > 1}
              onMove={move}
              onRemove={() => remove(index)}
            />
          </div>
          <TextField
            path={`${path}.items.${index}.lead`}
            label="Bold lead-in (optional)"
            hint="Shown in bold before the text."
          />
          <TextField path={`${path}.items.${index}.text`} label="Text" multiline />
        </div>
      ))}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => append({ lead: "", text: "" })}
      >
        <PlusIcon aria-hidden="true" /> Add item
      </Button>
    </div>
  );
}

function Block({ path, type }: { path: string; type: BlockType }) {
  const { register } = useFormContext();

  if (type === "heading") return <TextField path={`${path}.text`} label="Heading" />;

  if (type === "paragraph") {
    return (
      <div className="space-y-3">
        <TextField
          path={`${path}.lead`}
          label="Bold lead-in (optional)"
          hint="Shown in bold before the paragraph."
        />
        <TextField path={`${path}.text`} label="Paragraph" multiline />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4" {...register(`${path}.ordered`)} />
        Numbered list
      </label>
      <ListItems path={path} />
    </div>
  );
}

/**
 * The body of a policy page: headings, paragraphs and lists in order. Plain text only. A few
 * phrases (Terms of Use, Privacy Policy, Research-Use-Only Policy, Shipping & Payment, contact
 * page) link to the page they name when they appear in a paragraph or list item.
 */
export function BlocksField({ path }: { path: string }) {
  const { control } = useFormContext();
  const { fields, append, remove, move } = useFieldArray({ control, name: path });
  const watched = (useWatch({ name: path }) as { type: BlockType }[] | undefined) ?? [];
  const error = useFieldError(path);

  return (
    <fieldset className="space-y-4">
      <legend className="text-sm font-medium">Page text</legend>
      <p className="text-ink-600 text-xs">
        These phrases turn into links when they appear in a paragraph or list item: “Terms of Use”,
        “Privacy Policy”, “Research-Use-Only Policy”, “Shipping &amp; Payment” and “contact page”.
      </p>

      {fields.map((field, index) => {
        const type = watched[index]?.type ?? "paragraph";
        return (
          <div key={field.id} className="border-ink-200 space-y-3 rounded-lg border bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-ink-950 text-sm font-semibold">
                {index + 1}. {BLOCK_NAMES[type]}
              </p>
              <ListControls
                name={`${BLOCK_NAMES[type].toLowerCase()} ${index + 1}`}
                index={index}
                count={fields.length}
                canRemove={fields.length > 1}
                onMove={move}
                onRemove={() => remove(index)}
              />
            </div>
            <Block path={`${path}.${index}`} type={type} />
          </div>
        );
      })}

      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(Object.keys(NEW_BLOCKS) as BlockType[]).map((type) => (
          <Button
            key={type}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => append(structuredClone(NEW_BLOCKS[type]))}
          >
            <PlusIcon aria-hidden="true" /> Add {BLOCK_NAMES[type].toLowerCase()}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
