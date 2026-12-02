import { z } from "zod";

import { recentMonths } from "@/features/admin/orders/utils/orderMonths";
import { logger } from "@/lib/logger";
import type { Item } from "@/lib/dynamodb/entities";
import { fail, ok, type ServiceResult } from "@/types/result";

import type { ActivityEntry, ActivityFilters, ActivityPage } from "../types";
import { actionLabel, areaOfAction, findArea } from "../utils/areas";
import { activityHref } from "../utils/links";
import type { ActivityRepository } from "./activity.repository";

/**
 * The activity log screen's rules (D47): read the audit items, a month at a time, newest first,
 * filtered by person and area, in pages. Read only, and every read is one Query on the month's
 * partition. The Owner-only check is in the page, not here.
 */

/** Entries shown per page. */
export const ACTIVITY_PAGE_SIZE = 25;
/** Items DynamoDB reads per Query before the filter. */
const READ_LIMIT = 100;
/** Queries per page of results, so a quiet filter on a busy month always ends. */
const MAX_QUERIES = 5;
const MAX_PERSON_LENGTH = 100;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const keySchema = z.object({ PK: z.string(), SK: z.string() }).strict();

export interface ActivityDeps {
  repository: ActivityRepository;
  /** Product id → name, for readable lines. Failure leaves the id in place. */
  productNames?: () => Promise<ReadonlyMap<string, string>>;
  /** Discount id → its code (or its name when automatic). Read only when a page shows a discount. */
  discountNames?: () => Promise<ReadonlyMap<string, string>>;
}

export interface ActivityService {
  list(filters: ActivityFilters, cursor?: string): Promise<ServiceResult<ActivityPage>>;
  /** The last few entries of the current month, for the admin home. */
  latest(now: Date, count: number): Promise<ActivityEntry[]>;
}

export function encodeCursor(key: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(key)).toString("base64url");
}

/** The cursor's key, only if it is well formed and belongs to the month asked for. */
export function decodeCursor(cursor: string, month: string): Record<string, unknown> | null {
  try {
    const parsed = keySchema.safeParse(JSON.parse(Buffer.from(cursor, "base64url").toString()));
    return parsed.success && parsed.data.PK === `AUDIT#${month}` ? parsed.data : null;
  } catch {
    return null;
  }
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function roleChange(changes: unknown): string | null {
  if (typeof changes !== "object" || changes === null) return null;
  const role = (changes as Record<string, unknown>).role;
  if (typeof role !== "object" || role === null) return null;
  const { from, to } = role as { from?: unknown; to?: unknown };
  const label = (value: unknown) =>
    value === "owner" ? "Owner" : value === "editor" ? "Editor" : "no role";
  return `${label(from)} → ${label(to)}`;
}

function exportedCount(changes: unknown): string | null {
  if (typeof changes !== "object" || changes === null) return null;
  const customers = (changes as Record<string, unknown>).customers;
  if (typeof customers !== "object" || customers === null) return null;
  const { to } = customers as { to?: unknown };
  return typeof to === "number" ? `${to} ${to === 1 ? "customer" : "customers"}` : null;
}

export function toEntry(
  item: Item,
  productNames: ReadonlyMap<string, string>,
  discountNames: ReadonlyMap<string, string> = new Map(),
): ActivityEntry {
  const action = text(item.action) ?? "unknown";
  const target = text(item.target);
  const isProduct = action.startsWith("product_");
  const isDiscount = action.startsWith("discount_");
  const isCustomer = action.startsWith("customer_") || action === "customers_exported";

  return {
    id: text(item.id) ?? `${item.PK}|${item.SK}`,
    timestamp: text(item.timestamp) ?? "",
    actorEmail: text(item.actor_email) ?? "",
    actorRole: item.actor_role === "owner" || item.actor_role === "editor" ? item.actor_role : null,
    action,
    areaLabel: areaOfAction(action)?.label ?? "Other",
    actionLabel: actionLabel(action),
    // The id stays in `href` only; people read the code, or the name of an automatic discount.
    subject:
      // A customer is named by a random id nobody reads: the line says what happened instead.
      isCustomer
        ? null
        : isProduct && target
          ? (productNames.get(target) ?? target)
          : isDiscount && target
            ? (discountNames.get(target) ?? target)
            : target,
    detail: action.startsWith("staff_")
      ? roleChange(item.changes)
      : action === "customers_exported"
        ? exportedCount(item.changes)
        : null,
    href: activityHref(action, target),
  };
}

export function createActivityService({
  repository,
  productNames,
  discountNames,
}: ActivityDeps): ActivityService {
  async function names(): Promise<ReadonlyMap<string, string>> {
    try {
      return (await productNames?.()) ?? new Map();
    } catch (error) {
      logger.warn("admin_activity_product_names_failed", { error });
      return new Map();
    }
  }

  /** Reads the discount names only when one of these entries is about a discount. */
  async function discountMap(items: readonly Item[]): Promise<ReadonlyMap<string, string>> {
    if (!discountNames || !items.some((item) => text(item.action)?.startsWith("discount_"))) {
      return new Map();
    }
    try {
      return await discountNames();
    } catch (error) {
      logger.warn("admin_activity_discount_names_failed", { error });
      return new Map();
    }
  }

  return {
    async list(filters, cursor) {
      if (!MONTH.test(filters.month))
        return fail("VALIDATION_FAILED", "Choose a month from the list.");

      const person = filters.person?.trim().toLowerCase().slice(0, MAX_PERSON_LENGTH) || undefined;
      const area = filters.area ? findArea(filters.area) : null;
      if (filters.area && !area) return fail("VALIDATION_FAILED", "Choose an area from the list.");

      let startKey: Record<string, unknown> | undefined;
      if (cursor) {
        startKey = decodeCursor(cursor, filters.month) ?? undefined;
        if (!startKey)
          return fail("VALIDATION_FAILED", "That page link is not valid. Start again.");
      }

      try {
        const items: Item[] = [];
        let lastKey = startKey;
        let more = true;

        for (
          let query = 0;
          query < MAX_QUERIES && more && items.length < ACTIVITY_PAGE_SIZE;
          query += 1
        ) {
          const result = await repository.queryMonth({
            month: filters.month,
            person,
            prefixes: area?.prefixes,
            startKey: lastKey,
            limit: READ_LIMIT,
          });
          items.push(...result.items);
          lastKey = result.lastKey;
          more = lastKey !== undefined;
        }

        // A page that overshot keeps its extra items out of sight, so resume from the last shown one.
        const shown = items.slice(0, ACTIVITY_PAGE_SIZE);
        let nextKey: Record<string, unknown> | undefined = more ? lastKey : undefined;
        if (items.length > shown.length) {
          const last = shown[shown.length - 1];
          nextKey = { PK: last.PK, SK: last.SK };
        }

        const [productMap, discountMap_] = await Promise.all([names(), discountMap(shown)]);
        return ok({
          entries: shown.map((item) => toEntry(item, productMap, discountMap_)),
          nextCursor: nextKey ? encodeCursor(nextKey) : null,
        });
      } catch (error) {
        logger.error("admin_activity_read_failed", { error });
        return fail("UNEXPECTED", "The activity log could not be read. Try again in a moment.");
      }
    },

    async latest(now, count) {
      // This month first; early in a month the entries run out, so read the month before too.
      const months = recentMonths(now, 2);
      const items: Item[] = [];
      for (const month of months) {
        if (items.length >= count) break;
        const result = await repository.queryMonth({ month, limit: count - items.length });
        items.push(...result.items);
      }
      const latest = items.slice(0, count);
      const [productMap, discountMap_] = await Promise.all([names(), discountMap(latest)]);
      return latest.map((item) => toEntry(item, productMap, discountMap_));
    },
  };
}
