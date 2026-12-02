import {
  buildDiscountCodeGuard,
  buildDiscountItem,
  keys,
  type DiscountSource,
  type Item,
} from "@/lib/dynamodb/entities";

import type { DiscountRepository, DiscountWriteStep } from "./discount.repository";

/** Test helpers: discount items and an in-memory repository. Never imported by the app. */

export const FIXED_NOW = new Date("2026-12-10T12:00:00.000Z");

export function makeDiscountSource(overrides: Partial<DiscountSource> = {}): DiscountSource {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    method: "automatic",
    kind: "order",
    value_type: "percent",
    value: 10,
    targets: [],
    once_per_customer: false,
    starts_at: "2026-12-01T00:00:00.000Z",
    turned_off: false,
    label: "10% off your order",
    version: 1,
    use_count: 0,
    total_discount_cents: 0,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

export function makeDiscountItem(overrides: Partial<DiscountSource> = {}): Item {
  return buildDiscountItem(makeDiscountSource(overrides));
}

/** An in-memory repository: guards and discounts by key, customer uses by id and hash. */
export class FakeDiscountRepository implements DiscountRepository {
  readonly commits: (readonly DiscountWriteStep[])[] = [];
  private readonly items = new Map<string, Item>();
  private readonly uses = new Set<string>();

  constructor(items: readonly Item[] = [], codes: Record<string, string> = {}) {
    for (const item of items) this.items.set(`${item.PK}|${item.SK}`, item);
    for (const [code, id] of Object.entries(codes)) {
      const guard = buildDiscountCodeGuard(code, id, "2026-12-01T00:00:00.000Z");
      this.items.set(`${guard.PK}|${guard.SK}`, guard);
    }
  }

  markUsed(discountId: string, customerHash: string): void {
    this.uses.add(`${discountId}|${customerHash}`);
  }

  async listItems(): Promise<Item[]> {
    return [...this.items.values()].filter((item) => item.entity === "discount");
  }

  async getItem(id: string): Promise<Item | null> {
    const key = keys.discount(id);
    return this.items.get(`${key.PK}|${key.SK}`) ?? null;
  }

  async getItemByCode(code: string): Promise<Item | null> {
    const key = keys.discountCode(code);
    const guard = this.items.get(`${key.PK}|${key.SK}`);
    return guard ? this.getItem(String(guard.discount_id)) : null;
  }

  async hasCustomerUsed(discountId: string, customerHash: string): Promise<boolean> {
    return this.uses.has(`${discountId}|${customerHash}`);
  }

  async commit(steps: readonly DiscountWriteStep[]): Promise<void> {
    this.commits.push(steps);
  }
}
