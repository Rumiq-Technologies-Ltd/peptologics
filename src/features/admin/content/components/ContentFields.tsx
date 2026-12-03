"use client";

import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import { BlocksField } from "./BlocksField";
import { ContentImageField } from "./ContentImageField";
import { ListControls } from "./ListControls";
import { TextField, useFieldError } from "./TextField";
import type { FieldSpec } from "./fields";

/** A list of plain strings (paragraphs), each its own box. */
function StringListField({
  path,
  label,
  itemLabel,
  max,
}: {
  path: string;
  label: string;
  itemLabel: string;
  max: number;
}) {
  const { setValue } = useFormContext();
  const values = (useWatch({ name: path }) as string[] | undefined) ?? [];
  const error = useFieldError(path);

  function update(next: string[]): void {
    setValue(path, next, { shouldDirty: true });
  }

  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="text-sm font-medium">{label}</legend>
      {values.map((_, index) => (
        <div key={index} className="flex items-start gap-2">
          <div className="flex-1">
            <TextField path={`${path}.${index}`} label={`${itemLabel} ${index + 1}`} multiline />
          </div>
          <div className="pt-6">
            <ListControls
              name={`${itemLabel.toLowerCase()} ${index + 1}`}
              index={index}
              count={values.length}
              canRemove={values.length > 1}
              onMove={(from, to) => {
                const next = [...values];
                const [moved] = next.splice(from, 1);
                if (moved !== undefined) next.splice(to, 0, moved);
                update(next);
              }}
              onRemove={() => update(values.filter((_, i) => i !== index))}
            />
          </div>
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
        disabled={values.length >= max}
        onClick={() => update([...values, ""])}
      >
        <PlusIcon aria-hidden="true" /> Add {itemLabel.toLowerCase()}
      </Button>
    </fieldset>
  );
}

function ObjectListField({
  path,
  spec,
}: {
  path: string;
  spec: Extract<FieldSpec, { kind: "objectList" }>;
}) {
  const { control } = useFormContext();
  const { fields, append, remove, move } = useFieldArray({ control, name: path });
  const error = useFieldError(path);

  return (
    <fieldset className="min-w-0 space-y-4">
      <legend className="text-sm font-medium">{spec.label}</legend>
      {fields.map((field, index) => (
        <div key={field.id} className="border-ink-200 space-y-3 rounded-lg border bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-ink-950 text-sm font-semibold">
              {spec.itemLabel} {index + 1}
            </p>
            {spec.fixed ? null : (
              <ListControls
                name={`${spec.itemLabel.toLowerCase()} ${index + 1}`}
                index={index}
                count={fields.length}
                canRemove={fields.length > 1}
                onMove={move}
                onRemove={() => remove(index)}
              />
            )}
          </div>
          {spec.fields.map((child) => (
            <FieldRenderer
              key={`${child.kind}-${"name" in child ? child.name : ""}`}
              spec={child}
              prefix={`${path}.${index}`}
            />
          ))}
        </div>
      ))}
      {error ? (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      ) : null}
      {spec.fixed ? null : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={spec.max !== undefined && fields.length >= spec.max}
          onClick={() => append(structuredClone(spec.newItem ?? {}))}
        >
          <PlusIcon aria-hidden="true" /> Add {spec.itemLabel.toLowerCase()}
        </Button>
      )}
    </fieldset>
  );
}

/** Renders one field spec at `prefix.name` (or at the root). */
export function FieldRenderer({
  spec,
  prefix,
  uploadEnabled,
}: {
  spec: FieldSpec;
  prefix?: string;
  /** False when no media bucket is configured. Only the picture field reads it. */
  uploadEnabled?: boolean;
}) {
  const at = (name: string): string => (prefix ? `${prefix}.${name}` : name);

  switch (spec.kind) {
    case "text":
      return <TextField path={at(spec.name)} label={spec.label} hint={spec.hint} />;
    case "textarea":
      return <TextField path={at(spec.name)} label={spec.label} hint={spec.hint} multiline />;
    case "stringList":
      return (
        <StringListField
          path={at(spec.name)}
          label={spec.label}
          itemLabel={spec.itemLabel}
          max={spec.max}
        />
      );
    case "objectList":
      return <ObjectListField path={at(spec.name)} spec={spec} />;
    case "blocks":
      return <BlocksField path={at(spec.name)} />;
    case "image":
      return <ContentImageField uploadEnabled={uploadEnabled} />;
  }
}
