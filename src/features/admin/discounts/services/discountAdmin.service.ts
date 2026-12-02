import { randomUUID } from "node:crypto";

import type {
  AdminDiscount,
  DiscountActor,
  DiscountChangeOutcome,
} from "@/features/admin/discounts/types";
import { buildChangeAuditItem } from "@/features/admin/services/auditItem";
import {
  DiscountWriteConflict,
  type DiscountRepository,
  type DiscountWriteStep,
} from "@/features/discounts/services/discount.repository";
import { toDiscount } from "@/features/discounts/services/discount.mapper";
import type { Discount } from "@/features/discounts/types";
import { normalizeCouponCode } from "@/features/discounts/utils/code";
import { discountStatus } from "@/features/discounts/utils/evaluate";
import {
  discountInputSchema,
  toFieldErrors,
  type DiscountInput,
} from "@/features/discounts/validation/discount.schema";
import {
  buildDiscountCodeGuard,
  buildDiscountItem,
  keys,
  type AuditAction,
  type DiscountSource,
  type Item,
} from "@/lib/dynamodb/entities";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/types/result";

/**
 * Admin discount rules (D48, ADR-044): create, edit, turn off, turn back on. Owner only; the
 * server actions check the role before anything here runs.
 *
 * Every change is one transaction: the discount, its code guard (claimed or moved in the same
 * transaction, so a code can never belong to two discounts and a freed code is free at once) and
 * its audit item, so a change cannot exist without its log line. Nothing is deleted: Turn off
 * keeps the discount and its report. Usage counters are never written by an edit.
 */

export interface DiscountAdminService {
  list(now?: Date): Promise<AdminDiscount[]>;
  get(id: string, now?: Date): Promise<AdminDiscount | null>;
  create(input: unknown, actor: DiscountActor): Promise<ServiceResult<DiscountChangeOutcome>>;
  update(
    id: string,
    expectedVersion: number,
    input: unknown,
    actor: DiscountActor,
  ): Promise<ServiceResult<DiscountChangeOutcome>>;
  setTurnedOff(
    id: string,
    expectedVersion: number,
    turnedOff: boolean,
    actor: DiscountActor,
  ): Promise<ServiceResult<DiscountChangeOutcome>>;
}

export interface DiscountAdminDeps {
  repository: DiscountRepository;
  now?: () => Date;
  newId?: () => string;
}

const VALIDATION_MESSAGE = "Check the highlighted fields and try again.";
const CONFLICT_MESSAGE = "This discount changed since you opened it. Reload.";
const CODE_TAKEN_MESSAGE = "Another discount already uses that code.";
const NOT_FOUND_MESSAGE = "That discount no longer exists.";

type Changes = Record<string, { from: unknown; to: unknown }>;

/** The stored fields an edit controls. Absent (undefined) means the attribute is removed. */
interface StoredFields {
  method: string;
  kind: string;
  value_type: string;
  value: number;
  targets: { product_name: string; product_id?: string; strength_mg?: number }[];
  min_spend_cents?: number;
  min_items?: number;
  max_uses?: number;
  once_per_customer: boolean;
  starts_at: string;
  ends_at?: string;
  label: string;
  code?: string;
  code_display?: string;
  announcement?: string;
}

function toStoredFields(input: DiscountInput): StoredFields {
  const typedCode = (input.code ?? "").trim();
  const code = input.method === "code" ? normalizeCouponCode(typedCode) : undefined;

  return {
    method: input.method,
    kind: input.kind,
    value_type: input.valueType,
    value: input.valueType === "fixed" ? Math.round(input.value * 100) : input.value,
    targets:
      input.kind === "products"
        ? input.targets.map((target) => ({
            product_name: target.productName,
            // One strength is stored by its stable id; "every strength" is stored by name only.
            ...(target.productId === null
              ? {}
              : {
                  product_id: target.productId,
                  ...(target.strengthMg === null ? {} : { strength_mg: target.strengthMg }),
                }),
          }))
        : [],
    min_spend_cents:
      input.minimum === "spend" && input.minSpend !== undefined
        ? Math.round(input.minSpend * 100)
        : undefined,
    min_items: input.minimum === "items" ? input.minItems : undefined,
    max_uses: input.maxUses,
    once_per_customer: input.oncePerCustomer,
    starts_at: new Date(input.startsAt).toISOString(),
    ends_at: input.endsAt ? new Date(input.endsAt).toISOString() : undefined,
    label: input.label,
    code,
    // Kept only when the promoted spelling differs from the canonical key, like "MO.BIOHACK".
    code_display: code && typedCode !== code ? typedCode : undefined,
    announcement: input.announcement ? input.announcement : undefined,
  };
}

/** `SET` for present fields, `REMOVE` for absent ones, built from the field map. */
function buildUpdate(fields: StoredFields, extra: Record<string, unknown>) {
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const sets: string[] = [];
  const removes: string[] = [];

  const all: Record<string, unknown> = { ...fields, ...extra };
  Object.entries(all).forEach(([name, value], index) => {
    names[`#f${index}`] = name;
    if (value === undefined) {
      removes.push(`#f${index}`);
    } else {
      values[`:f${index}`] = value;
      sets.push(`#f${index} = :f${index}`);
    }
  });

  const update = [
    sets.length ? `SET ${sets.join(", ")}` : "",
    removes.length ? `REMOVE ${removes.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return { update, names, values };
}

function diffFields(before: Discount, after: StoredFields): Changes {
  const changes: Changes = {};
  const pairs: [string, unknown, unknown][] = [
    ["label", before.label, after.label],
    ["method", before.method, after.method],
    ["kind", before.kind, after.kind],
    ["valueType", before.valueType, after.value_type],
    ["value", before.value, after.value],
    ["code", before.code, after.code],
    ["minSpendCents", before.minSpendCents ?? undefined, after.min_spend_cents],
    ["minItems", before.minItems ?? undefined, after.min_items],
    ["maxUses", before.maxUses ?? undefined, after.max_uses],
    ["oncePerCustomer", before.oncePerCustomer, after.once_per_customer],
    ["startsAt", before.startsAt, after.starts_at],
    ["endsAt", before.endsAt ?? undefined, after.ends_at],
    ["announcement", before.announcement ?? undefined, after.announcement],
    [
      "targets",
      JSON.stringify(before.targets),
      JSON.stringify(
        after.targets.map((t) => ({
          productName: t.product_name,
          productId: t.product_id ?? null,
          strengthMg: t.strength_mg ?? null,
        })),
      ),
    ],
  ];

  for (const [field, from, to] of pairs) {
    if (from !== to) changes[field] = { from: from ?? null, to: to ?? null };
  }

  return changes;
}

export function createDiscountAdminService({
  repository,
  now = () => new Date(),
  newId = randomUUID,
}: DiscountAdminDeps): DiscountAdminService {
  function toAdmin(item: Item, at: Date): AdminDiscount {
    const discount = toDiscount(item);
    return { ...discount, status: discountStatus(discount, at) };
  }

  function validate(input: unknown): ServiceResult<DiscountInput> {
    const parsed = discountInputSchema.safeParse(input);
    return parsed.success
      ? ok(parsed.data)
      : fail("VALIDATION_FAILED", VALIDATION_MESSAGE, { fieldErrors: toFieldErrors(parsed.error) });
  }

  async function commit(steps: DiscountWriteStep[]): Promise<ServiceResult<null>> {
    try {
      await repository.commit(steps);
      return ok(null);
    } catch (error) {
      if (error instanceof DiscountWriteConflict) {
        if (error.kind === "code_taken") {
          return fail("VALIDATION_FAILED", VALIDATION_MESSAGE, {
            fieldErrors: { code: [CODE_TAKEN_MESSAGE] },
          });
        }
        if (error.kind === "missing") return fail("NOT_FOUND", NOT_FOUND_MESSAGE);
        return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
      }
      logger.error("admin_discount_write_failed", { error });
      return fail("PERSISTENCE_FAILED", "Unable to save the discount. Please try again.");
    }
  }

  function auditStep(
    actor: DiscountActor,
    action: AuditAction,
    id: string,
    changes: Changes,
    at: Date,
  ): DiscountWriteStep {
    return { item: buildChangeAuditItem(actor, action, id, changes, at) };
  }

  const versionCondition = (expected: number) => ({
    expression: "attribute_exists(PK) AND (attribute_not_exists(#v) OR #v = :v)",
    names: { "#v": "version" },
    values: { ":v": expected },
  });

  const service: DiscountAdminService = {
    async list(at = now()): Promise<AdminDiscount[]> {
      const items = await repository.listItems();
      return items
        .map((item) => toAdmin(item, at))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async get(id, at = now()): Promise<AdminDiscount | null> {
      const item = await repository.getItem(id);
      return item ? toAdmin(item, at) : null;
    },

    async create(rawInput, actor): Promise<ServiceResult<DiscountChangeOutcome>> {
      const validated = validate(rawInput);
      if (!validated.success) return validated;

      const at = now();
      const stamp = at.toISOString();
      const id = newId();
      const fields = toStoredFields(validated.data);

      const source: DiscountSource = {
        id,
        ...fields,
        turned_off: false,
        version: 1,
        use_count: 0,
        total_discount_cents: 0,
        created_at: stamp,
        updated_at: stamp,
      };
      const item = buildDiscountItem(source);

      const steps: DiscountWriteStep[] = [
        { item, condition: { expression: "attribute_not_exists(PK)" }, onConflict: "version" },
        ...(fields.code
          ? [
              {
                item: buildDiscountCodeGuard(fields.code, id, stamp),
                condition: { expression: "attribute_not_exists(PK)" },
                onConflict: "code_taken" as const,
              },
            ]
          : []),
        auditStep(actor, "discount_created", id, { label: { from: null, to: fields.label } }, at),
      ];

      const written = await commit(steps);
      if (!written.success) return written;

      return ok({ discount: toAdmin(item, at) });
    },

    async update(
      id,
      expectedVersion,
      rawInput,
      actor,
    ): Promise<ServiceResult<DiscountChangeOutcome>> {
      const validated = validate(rawInput);
      if (!validated.success) return validated;

      const existingItem = await repository.getItem(id);
      if (!existingItem) return fail("NOT_FOUND", NOT_FOUND_MESSAGE);
      const existing = toDiscount(existingItem);
      if (existing.version !== expectedVersion) return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);

      const at = now();
      const stamp = at.toISOString();
      const fields = toStoredFields(validated.data);
      const changes = diffFields(existing, fields);

      if (Object.keys(changes).length === 0) {
        return ok({ discount: toAdmin(existingItem, at) });
      }

      const { update, names, values } = buildUpdate(fields, {
        version: expectedVersion + 1,
        updated_at: stamp,
      });

      const steps: DiscountWriteStep[] = [
        {
          kind: "update",
          key: keys.discount(id),
          update,
          names,
          values,
          condition: versionCondition(expectedVersion),
          onConflict: "version",
        },
      ];

      // The code moves in the same transaction: the old one is freed, the new one claimed.
      if (existing.code !== (fields.code ?? null)) {
        if (existing.code) {
          steps.push({
            kind: "delete",
            key: keys.discountCode(existing.code),
            condition: {
              expression: "discount_id = :id",
              values: { ":id": id },
            },
            onConflict: "version",
          });
        }
        if (fields.code) {
          steps.push({
            item: buildDiscountCodeGuard(fields.code, id, stamp),
            condition: { expression: "attribute_not_exists(PK)" },
            onConflict: "code_taken",
          });
        }
      }

      steps.push(
        auditStep(
          actor,
          "discount_updated",
          id,
          { label: { from: existing.label, to: fields.label }, ...changes },
          at,
        ),
      );

      const written = await commit(steps);
      if (!written.success) return written;

      const saved = await repository.getItem(id);
      return saved ? ok({ discount: toAdmin(saved, at) }) : fail("NOT_FOUND", NOT_FOUND_MESSAGE);
    },

    async setTurnedOff(
      id,
      expectedVersion,
      turnedOff,
      actor,
    ): Promise<ServiceResult<DiscountChangeOutcome>> {
      const existingItem = await repository.getItem(id);
      if (!existingItem) return fail("NOT_FOUND", NOT_FOUND_MESSAGE);
      const existing = toDiscount(existingItem);
      if (existing.version !== expectedVersion) return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);

      const at = now();
      const written = await commit([
        {
          kind: "update",
          key: keys.discount(id),
          update: "SET turned_off = :off, #v = :next, updated_at = :at",
          names: {},
          values: { ":off": turnedOff, ":next": expectedVersion + 1, ":at": at.toISOString() },
          condition: versionCondition(expectedVersion),
          onConflict: "version",
        },
        auditStep(
          actor,
          turnedOff ? "discount_turned_off" : "discount_turned_on",
          id,
          { label: { from: existing.label, to: existing.label } },
          at,
        ),
      ]);
      if (!written.success) return written;

      const saved = await repository.getItem(id);
      return saved ? ok({ discount: toAdmin(saved, at) }) : fail("NOT_FOUND", NOT_FOUND_MESSAGE);
    },
  };

  return service;
}
