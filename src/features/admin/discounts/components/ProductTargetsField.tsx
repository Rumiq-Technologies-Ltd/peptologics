"use client";

import type { DiscountTarget } from "@/features/discounts/types";
import type { CatalogChoice } from "@/features/admin/discounts/utils/discountForm";

/**
 * Chooses the products a discount covers: every strength of a product (matched by name, so a
 * strength added later is covered) or single strengths (matched by the product's stable id).
 * Checkboxes, so it works by keyboard and on a phone.
 */
interface ProductTargetsFieldProps {
  catalog: CatalogChoice[];
  value: DiscountTarget[];
  onChange: (next: DiscountTarget[]) => void;
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function ProductTargetsField({ catalog, value, onChange }: ProductTargetsFieldProps) {
  const hasAll = (name: string) =>
    value.some((target) => target.productId === null && sameName(target.productName, name));
  const hasStrength = (id: string) => value.some((target) => target.productId === id);

  function toggleAll(name: string, checked: boolean): void {
    // Choosing "all" replaces any single strengths of the same product.
    const others = value.filter((target) => !sameName(target.productName, name));
    onChange(
      checked ? [...others, { productName: name, productId: null, strengthMg: null }] : others,
    );
  }

  function toggleStrength(name: string, id: string, strengthMg: number, checked: boolean): void {
    const without = value.filter((target) => target.productId !== id);
    onChange(checked ? [...without, { productName: name, productId: id, strengthMg }] : without);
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
                  <label key={strength.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={hasStrength(strength.id)}
                      onChange={(event) =>
                        toggleStrength(
                          choice.name,
                          strength.id,
                          strength.strengthMg,
                          event.target.checked,
                        )
                      }
                    />
                    {strength.strengthMg} {choice.unit}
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
