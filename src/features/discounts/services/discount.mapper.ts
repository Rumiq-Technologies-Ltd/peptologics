import type {
  Discount,
  DiscountKind,
  DiscountMethod,
  DiscountTarget,
  DiscountValueType,
} from "@/features/discounts/types";
import type { Item } from "@/lib/dynamodb/entities";

/** Turns a stored discount item into the domain shape. Anything unexpected falls to a safe value. */

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function whole(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toTargets(value: unknown): DiscountTarget[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry): DiscountTarget[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const {
      product_name: name,
      product_id: id,
      strength_mg: strength,
    } = entry as Record<string, unknown>;
    if (typeof name !== "string" || name.length === 0) return [];
    return [
      {
        productName: name,
        productId: typeof id === "string" && id.length > 0 ? id : null,
        strengthMg: typeof strength === "number" ? strength : null,
      },
    ];
  });
}

export function toDiscount(item: Item): Discount {
  return {
    id: String(item.id),
    method: (item.method === "automatic" ? "automatic" : "code") satisfies DiscountMethod,
    kind: (item.kind === "products" ? "products" : "order") satisfies DiscountKind,
    valueType: (item.value_type === "fixed" ? "fixed" : "percent") satisfies DiscountValueType,
    value: whole(item.value) ?? 0,
    targets: toTargets(item.targets),
    minSpendCents: whole(item.min_spend_cents),
    minItems: whole(item.min_items),
    maxUses: whole(item.max_uses),
    oncePerCustomer: item.once_per_customer === true,
    startsAt: String(item.starts_at),
    endsAt: text(item.ends_at),
    turnedOff: item.turned_off === true,
    label: String(item.label ?? ""),
    code: text(item.code),
    codeDisplay: text(item.code_display),
    announcement: text(item.announcement),
    version: whole(item.version) ?? 0,
    useCount: whole(item.use_count) ?? 0,
    totalDiscountCents: whole(item.total_discount_cents) ?? 0,
    lastUsedAt: text(item.last_used_at),
    createdAt: String(item.created_at),
    updatedAt: String(item.updated_at ?? item.created_at),
  };
}
