"use client";

import { useId, useState } from "react";
import { Controller, get, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { ChevronRightIcon, PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/utils/cn";

import { BLOCK_NAMES, blockSummary, type BlockValue } from "./blockSummary";
import { ListControls } from "./ListControls";
import { TextField, useFieldError } from "./TextField";

/** What a new block starts as. */
const NEW_BLOCKS = {
  heading: { type: "heading", text: "" },
  paragraph: { type: "paragraph", lead: "", text: "" },
  list: { type: "list", ordered: false, items: [{ lead: "", text: "" }] },
} as const;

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
        <p role="alert" className="text-danger text-sm">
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

function BlockBody({ path, type }: { path: string; type: BlockType }) {
  const { control } = useFormContext();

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
      <Controller
        control={control}
        name={`${path}.ordered`}
        render={({ field }) => (
          <div className="flex items-center gap-2">
            <Switch
              id={`${path}-ordered`}
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
            />
            <Label htmlFor={`${path}-ordered`}>Numbered list</Label>
          </div>
        )}
      />
      <ListItems path={path} />
    </div>
  );
}

/**
 * The body of a policy page as a compact list: each block shows its type and first line, and
 * opens to be edited. Blocks stay in the page while collapsed, so nothing is lost and every rule
 * still applies; a block with a problem opens by itself on Save. Plain text only. A few phrases
 * (Terms of Use, Privacy Policy, Research-Use-Only Policy, Shipping & Payment, contact page) link
 * to the page they name when they appear in a paragraph or list item.
 */
export function BlocksField({ path }: { path: string }) {
  const {
    control,
    formState: { errors },
  } = useFormContext();
  const { fields, append, remove, move } = useFieldArray({ control, name: path });
  const watched = (useWatch({ name: path }) as BlockValue[] | undefined) ?? [];
  const error = useFieldError(path);
  const baseId = useId();
  // Blocks that were there when the page opened start collapsed; one added since starts open, so
  // the author can type into it at once. A click, or Expand/Collapse all, overrides either.
  const [initialIds] = useState<ReadonlySet<string>>(
    () => new Set(fields.map((field) => field.id)),
  );
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(new Map());

  // A block with a problem stays open, so its message is never hidden inside a collapsed row.
  function isOpen(id: string, index: number): boolean {
    if (get(errors, `${path}.${index}`)) return true;
    return overrides.get(id) ?? !initialIds.has(id);
  }

  function toggle(id: string, index: number): void {
    setOverrides((current) => new Map(current).set(id, !isOpen(id, index)));
  }

  const allOpen = fields.length > 0 && fields.every((field, index) => isOpen(field.id, index));

  function setAll(value: boolean): void {
    setOverrides(new Map(fields.map((field) => [field.id, value])));
  }

  return (
    <fieldset className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-medium">Page text</legend>
        {fields.length > 0 ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setAll(!allOpen)}>
            {allOpen ? "Collapse all" : "Expand all"}
          </Button>
        ) : null}
      </div>
      <p className="admin-hint">
        These phrases turn into links when they appear in a paragraph or list item: “Terms of Use”,
        “Privacy Policy”, “Research-Use-Only Policy”, “Shipping &amp; Payment” and “contact page”.
      </p>

      <ul className="space-y-2">
        {fields.map((field, index) => {
          const block = watched[index];
          const type = block?.type ?? "paragraph";
          const expanded = isOpen(field.id, index);
          // By position, not by field id: the id is random, which would differ between server and browser.
          const bodyId = `${baseId}-block-${index}`;
          return (
            <li key={field.id} className="border-ink-200 rounded-lg border bg-white">
              <div className="flex items-center gap-2 pr-2">
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={bodyId}
                  onClick={() => toggle(field.id, index)}
                  className="hover:bg-ink-50 focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-3 text-left focus-visible:ring-2 focus-visible:outline-none"
                >
                  <ChevronRightIcon
                    aria-hidden="true"
                    className={cn(
                      "text-ink-500 size-4 shrink-0 transition-transform",
                      expanded && "rotate-90",
                    )}
                  />
                  <span className="text-ink-950 shrink-0 text-sm font-semibold">
                    {index + 1}. {BLOCK_NAMES[type]}
                  </span>
                  {expanded ? null : (
                    <span className="text-ink-600 truncate text-sm">{blockSummary(block)}</span>
                  )}
                </button>
                <ListControls
                  name={`${BLOCK_NAMES[type].toLowerCase()} ${index + 1}`}
                  index={index}
                  count={fields.length}
                  canRemove={fields.length > 1}
                  onMove={move}
                  onRemove={() => remove(index)}
                />
              </div>
              <div id={bodyId} hidden={!expanded} className="border-ink-200 border-t p-4">
                <BlockBody path={`${path}.${index}`} type={type} />
              </div>
            </li>
          );
        })}
      </ul>

      {error ? (
        <p role="alert" className="text-danger text-sm">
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
