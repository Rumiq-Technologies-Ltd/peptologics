import type { AdminDiscount } from "@/features/admin/discounts/types";
import type { DiscountInput } from "@/features/discounts/validation/discount.schema";
import { discountDisplayCode } from "@/features/discounts/utils/evaluate";

/** Conversion between a stored discount and the form's values. Pure, so it is testable. */

/** `2026-12-03T10:30` in the viewer's own time zone, for a datetime-local input. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The viewer's local `2026-12-03T10:30` as an ISO instant. Empty stays empty. */
export function localInputToIso(local: string | undefined): string | undefined {
  if (!local) return undefined;
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? local : date.toISOString();
}

export function emptyDiscountValues(now: Date): DiscountInput {
  return {
    method: "code",
    code: "",
    label: "",
    announcement: "",
    kind: "order",
    valueType: "percent",
    value: Number.NaN,
    targets: [],
    minimum: "none",
    oncePerCustomer: false,
    startsAt: toLocalInput(now.toISOString()),
    endsAt: "",
  };
}

export function toFormValues(discount: AdminDiscount): DiscountInput {
  return {
    method: discount.method,
    code: discount.method === "code" ? discountDisplayCode(discount) : "",
    label: discount.label,
    announcement: discount.announcement ?? "",
    kind: discount.kind,
    valueType: discount.valueType,
    value: discount.valueType === "fixed" ? discount.value / 100 : discount.value,
    targets: discount.targets,
    minimum:
      discount.minSpendCents !== null ? "spend" : discount.minItems !== null ? "items" : "none",
    minSpend: discount.minSpendCents !== null ? discount.minSpendCents / 100 : undefined,
    minItems: discount.minItems ?? undefined,
    maxUses: discount.maxUses ?? undefined,
    oncePerCustomer: discount.oncePerCustomer,
    startsAt: toLocalInput(discount.startsAt),
    endsAt: discount.endsAt ? toLocalInput(discount.endsAt) : "",
  };
}

/** What the server action receives: the same values with the dates as ISO instants. */
export function toActionInput(values: DiscountInput): DiscountInput {
  return {
    ...values,
    startsAt: localInputToIso(values.startsAt) ?? values.startsAt,
    endsAt: localInputToIso(values.endsAt),
  };
}

export interface CatalogChoice {
  name: string;
  /** `mg` for powders, `ml` for a liquid such as bacteriostatic water. */
  unit: string;
  /** Each strength is its own catalog item with its own id. */
  strengths: { id: string; strengthMg: number }[];
}

/** Groups active catalog items by product name, for the picker. Pure, so it is testable. */
export function buildCatalogChoices(
  products: readonly { id: string; name: string; strengthMg: number; strengthUnit: string }[],
): CatalogChoice[] {
  const byName = new Map<string, CatalogChoice>();

  for (const product of products) {
    const key = product.name.toLowerCase();
    const choice = byName.get(key) ?? {
      name: product.name,
      unit: product.strengthUnit,
      strengths: [],
    };
    choice.strengths.push({ id: product.id, strengthMg: product.strengthMg });
    byName.set(key, choice);
  }

  return [...byName.values()]
    .map((choice) => ({
      ...choice,
      strengths: [...choice.strengths].sort((a, b) => a.strengthMg - b.strengthMg),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}
