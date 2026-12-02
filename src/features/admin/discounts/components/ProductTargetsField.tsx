"use client";

import type { DiscountTarget } from "@/features/discounts/types";
import type { CatalogChoice } from "@/features/admin/discounts/utils/discountForm";

/**
 * Chooses the products a discount covers: every strength of a product (also covers a strength
 * added later) or single strengths. Checkboxes, so it works by keyboard and on a phone.
 */
interface ProductTargetsFieldProps {
  catalog: CatalogChoice[];
  value: DiscountTarget[];
  onChange: (next: DiscountTarget[]) => void;
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function ProductTargetsField({ catalog, value, onChange }: ProductTargetsFieldProps) {
  const hasAll = (name: string) =>
    value.some((target) => sameName(target.productName, name) && target.strengthMg === null);
  const hasStrength = (name: string, strength: number) =>
    value.some((target) => sameName(target.productName, name) && target.strengthMg === strength);

  function toggleAll(name: string, checked: boolean): void {
    const others = value.filter((target) => !sameName(target.productName, name));
    onChange(checked ? [...others, { productName: name, strengthMg: null }] : others);
  }

  function toggleStrength(name: string, strength: number, checked: boolean): void {
    const without = value.filter(
      (target) => !(sameName(target.productName, name) && target.strengthMg === strength),
    );
    onChange(checked ? [...without, { productName: name, strengthMg: strength }] : without);
  }

  return (
    <div className="border-ink-200 max-h-80 divide-y overflow-y-auto rounded-lg border bg-white">
      {catalog.map((choice) => {
        const all = hasAll(choice.name);
        return (
          <fieldset key={choice.name} className="p-3">
            <legend className="sr-only">{choice.name}</legend>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={all}
                onChange={(event) => toggleAll(choice.name, event.target.checked)}
              />
              {choice.name} <span className="text-ink-600 font-normal">(all strengths)</span>
            </label>
            {!all && choice.strengths.length > 1 ? (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-6">
                {choice.strengths.map((strength) => (
                  <label key={strength} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={hasStrength(choice.name, strength)}
                      onChange={(event) =>
                        toggleStrength(choice.name, strength, event.target.checked)
                      }
                    />
                    {strength} {choice.unit}
                  </label>
                ))}
              </div>
            ) : null}
          </fieldset>
        );
      })}
    </div>
  );
}
