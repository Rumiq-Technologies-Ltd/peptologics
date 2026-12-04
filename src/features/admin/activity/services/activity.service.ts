import { z } from "zod";

import { recentMonths } from "@/features/admin/orders/utils/orderMonths";
import { logger } from "@/lib/logger";
import type { Item } from "@/lib/dynamodb/entities";
import { fail, ok, type ServiceResult } from "@/types/result";

import type { ActivityEntry, ActivityFilters, ActivityPage } from "../types";
import {
  actionLabel,
  reportActionLabel,
  contentSubject,
  describeChanges,
  settingsSubject,
  staffSubject,
} from "../utils/activityLabels";
import { areaOfAction, findArea } from "../utils/areas";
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
  /**
   * `<productId>#<reportId>` → "Lab CODE", for the lab-report lines of one page. One batch read by
   * key, only for the reports the page shows. Failure leaves a neutral phrase in place.
   */
  reportNames?: (targets: readonly string[]) => Promise<ReadonlyMap<string, string>>;
}

/** What `toEntry` looks names up in. Each is empty when its read failed or was not needed. */
export interface NameLookups {
  products: ReadonlyMap<string, string>;
  discounts: ReadonlyMap<string, string>;
  reports: ReadonlyMap<string, string>;
}

const NO_NAMES: NameLookups = { products: new Map(), discounts: new Map(), reports: new Map() };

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

/** An order number or other plain segment, never anything else a target could hold. */
const PLAIN_SEGMENT = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * What the entry touched, in words. A raw id is never shown: a name that cannot be found becomes a
 * neutral phrase ("a product", "a lab report").
 */
function subjectOf(action: string, target: string | null, names: NameLookups): string | null {
  if (!target) return null;

  if (action === "product_reordered") return null;
  if (action.startsWith("product_")) {
    return action === "product_image_uploaded" ? null : (names.products.get(target) ?? "a product");
  }

  if (action.startsWith("discount_")) return names.discounts.get(target) ?? "a discount";

  if (action.startsWith("coa_")) {
    if (action === "coa_file_uploaded") return null;
    const [productId = "", reportId = ""] = target.split("#");
    const report = names.reports.get(`${productId}#${reportId}`) ?? "a lab report";
    const product = names.products.get(productId) ?? "a product";
    return `${report} on ${product}`;
  }

  if (action.startsWith("content_")) {
    return action === "content_image_uploaded"
      ? null
      : (contentSubject(target) ?? "a content section");
  }

  if (action.startsWith("order_")) return PLAIN_SEGMENT.test(target) ? target : null;
  if (action.startsWith("staff_")) return staffSubject(target) ?? "a staff member";
  if (action.startsWith("settings_")) return settingsSubject(target);

  // A customer is named by a random id nobody reads: the line says what happened instead.
  if (action.startsWith("customer_") || action === "customers_exported") return null;

  // A refused address is a path, not an id.
  if (action === "access_denied") return target.startsWith("/") ? target : null;

  return null;
}

/** A short parenthetical that belongs to the whole line rather than to one field. */
function detailOf(action: string, changes: unknown): string | null {
  if (typeof changes !== "object" || changes === null) return null;
  const record = changes as Record<string, unknown>;

  if (action === "staff_role_changed") return roleChange(changes);
  if (action === "customers_exported") return exportedCount(changes);

  if (action === "content_saved" || action === "content_restored") {
    const version = record.version;
    if (typeof version === "object" && version !== null) {
      const { to } = version as { to?: unknown };
      if (typeof to === "number" && Number.isFinite(to)) return `version ${to}`;
    }
  }
  return null;
}

export function toEntry(
  item: Item,
  productNames: ReadonlyMap<string, string>,
  discountNames: ReadonlyMap<string, string> = new Map(),
  reportNames: ReadonlyMap<string, string> = new Map(),
): ActivityEntry {
  const names: NameLookups = {
    ...NO_NAMES,
    products: productNames,
    discounts: discountNames,
    reports: reportNames,
  };
  const action = text(item.action) ?? "unknown";
  const target = text(item.target);
  let subject = subjectOf(action, target, names);
  let changes = action.startsWith("staff_") ? [] : describeChanges(action, item.changes);

  // One settings field that changed reads best as the subject: "Changed … Minimum age".
  if (
    action.startsWith("settings_") &&
    subject &&
    changes.length === 1 &&
    changes[0]?.to === null
  ) {
    changes = [];
    subject = `${subject}: ${describeChanges(action, item.changes)[0]?.label ?? ""}`;
  }

  return {
    id: text(item.id) ?? `${item.PK}|${item.SK}`,
    timestamp: text(item.timestamp) ?? "",
    actorEmail: text(item.actor_email) ?? "",
    actorRole: item.actor_role === "owner" || item.actor_role === "editor" ? item.actor_role : null,
    action,
    areaLabel: areaOfAction(action)?.label ?? "Other",
    actionLabel: action.startsWith("coa_report_")
      ? reportActionLabel(action, subject)
      : actionLabel(action),
    subject,
    detail: detailOf(action, item.changes),
    changes,
    href: activityHref(action, target),
  };
}

export function createActivityService({
  repository,
  productNames,
  discountNames,
  reportNames,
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

  /** Reads the report names only for the lab-report lines of this page, as one batch by key. */
  async function reportMap(items: readonly Item[]): Promise<ReadonlyMap<string, string>> {
    if (!reportNames) return new Map();
    const targets = [
      ...new Set(
        items
          .filter((item) => {
            const action = text(item.action) ?? "";
            return action.startsWith("coa_") && action !== "coa_file_uploaded";
          })
          .flatMap((item) => text(item.target) ?? []),
      ),
    ];
    if (targets.length === 0) return new Map();
    try {
      return await reportNames(targets);
    } catch (error) {
      logger.warn("admin_activity_report_names_failed", { error });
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

        const [productMap, discountMap_, reportMap_] = await Promise.all([
          names(),
          discountMap(shown),
          reportMap(shown),
        ]);
        return ok({
          entries: shown.map((item) => toEntry(item, productMap, discountMap_, reportMap_)),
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
      const [productMap, discountMap_, reportMap_] = await Promise.all([
        names(),
        discountMap(latest),
        reportMap(latest),
      ]);
      return latest.map((item) => toEntry(item, productMap, discountMap_, reportMap_));
    },
  };
}
