"use client";

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/utils/cn";

interface RadioCardsProps<T extends string> {
  /** The group's accessible name. */
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; title: string; description: string }[];
  idPrefix: string;
}

/**
 * A choice between a few options shown as cards, each with a one-line description. The radio's
 * name is the title alone, so it reads cleanly to a screen reader and in tests.
 */
export function RadioCards<T extends string>({
  label,
  value,
  onChange,
  options,
  idPrefix,
}: RadioCardsProps<T>) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => onChange(next as T)}
      className="sm:grid-cols-2"
    >
      {options.map((option) => {
        const titleId = `${idPrefix}-${option.value}-title`;
        return (
          <label
            key={option.value}
            className={cn(
              "border-ink-200 flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-3",
              "has-[[data-state=checked]]:border-brand-600 has-[[data-state=checked]]:bg-brand-50",
            )}
          >
            <RadioGroupItem value={option.value} aria-labelledby={titleId} className="mt-0.5" />
            <span className="min-w-0 text-sm">
              <span id={titleId} className="text-ink-950 block font-medium">
                {option.title}
              </span>
              <span className="text-ink-600 block">{option.description}</span>
            </span>
          </label>
        );
      })}
    </RadioGroup>
  );
}
