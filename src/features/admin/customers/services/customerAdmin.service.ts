import { randomUUID } from "node:crypto";

import {
  customerNotesSchema,
  tagsSchema,
} from "@/features/admin/customers/validation/customer.schema";
import { applyCustomerQuery, tagsInUse } from "@/features/admin/customers/utils/customerList";
import { customersToCsv } from "@/features/admin/customers/utils/csv";
import type {
  AdminCustomer,
  AdminCustomerDetail,
  AdminCustomerSummary,
  CustomerActor,
  CustomerListQuery,
  CustomerSummaryFigures,
} from "@/features/admin/customers/types";
import { createAuditEntry } from "@/features/admin/services/audit.service";
import { MAX_TRANSACTION_ITEMS } from "@/features/admin/services/adminCommit.types";
import { contribution } from "@/features/admin/orders/services/orderCustomerSteps";
import {
  CUSTOMER_SK,
  ERASED_MARKER,
  buildAuditItem,
  customerSortKey,
  keys,
  type AuditAction,
  type AuditSource,
  type Item,
} from "@/lib/dynamodb/entities";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/types/result";

import {
  CustomerWriteConflict,
  type CustomerAdminRepository,
  type CustomerWriteStep,
} from "./customerAdmin.repository";
import { toAdminCustomer, toCustomerOrderRow, toCustomerSummary } from "./customerAdmin.mapper";

/**
 * Admin customer rules (D49, ADR-045): list and read, staff notes and tags (Owner and Editor),
 * export to CSV, recalculate, and erase (Owner only; the pages and actions enforce the role).
 *
 * Personal data never reaches the audit log or the logs: every entry carries the customer's
 * random id or a count, and tag or note text is never copied.
 */

/** Orders erased per transaction: four writes each at most, under DynamoDB's limit of 100. */
const ERASE_ORDERS_PER_TRANSACTION = 20;
/** Links fixed per transaction when recalculating. */
const RECALCULATE_LINKS_PER_TRANSACTION = MAX_TRANSACTION_ITEMS - 10;

const CONFLICT_MESSAGE = "This customer changed since you opened the page. Reload.";
const MISSING_MESSAGE = "That customer no longer exists.";
const SAVE_FAILED_MESSAGE = "Unable to save the change. Please try again.";

export interface CustomerAdminDeps {
  repository: CustomerAdminRepository;
  /** The lookup key of an email: the HMAC that finds the customer's guard. */
  keyOf: (email: string) => string;
  now?: () => Date;
  newId?: () => string;
}

export interface CustomerAdminService {
  /** Every customer matching the filter, plus every tag in use (for the filter list). */
  list(query: CustomerListQuery): Promise<{ customers: AdminCustomerSummary[]; tags: string[] }>;
  /** The customer and every order link, or null. Does not write the audit line. */
  getDetail(customerId: string): Promise<AdminCustomerDetail | null>;
  summarize(): Promise<CustomerSummaryFigures>;
  saveNotes(
    customerId: string,
    body: unknown,
    expectedVersion: number,
    actor: CustomerActor,
  ): Promise<ServiceResult<AdminCustomer>>;
  saveTags(
    customerId: string,
    tags: unknown,
    expectedVersion: number,
    actor: CustomerActor,
  ): Promise<ServiceResult<AdminCustomer>>;
  /** Owner only. The CSV of the current filter, audited by count. */
  exportCsv(
    query: CustomerListQuery,
    actor: CustomerActor,
  ): Promise<ServiceResult<{ csv: string; count: number }>>;
  /** Owner only. Rebuilds the totals from the orders themselves. */
  recalculate(customerId: string, actor: CustomerActor): Promise<ServiceResult<null>>;
  /** Owner only. Irreversible: see `erase` below. */
  erase(customerId: string, actor: CustomerActor): Promise<ServiceResult<{ orders: number }>>;
}

function versionOf(item: Item): number {
  return typeof item.version === "number" ? item.version : 0;
}

export function createCustomerAdminService({
  repository,
  keyOf,
  now = () => new Date(),
  newId = randomUUID,
}: CustomerAdminDeps): CustomerAdminService {
  function auditStep(
    actor: CustomerActor,
    action: AuditAction,
    target: string | undefined,
    changes: AuditSource["changes"],
    at: Date,
  ): CustomerWriteStep {
    return {
      kind: "put",
      item: buildAuditItem(
        createAuditEntry(
          {
            actorEmail: actor.email,
            actorRole: actor.role,
            action,
            // The customer's random id: it names no one.
            target,
            changes,
            requestId: actor.requestId,
          },
          at,
          newId(),
        ),
      ),
    };
  }

  async function commit(steps: CustomerWriteStep[]): Promise<ServiceResult<null>> {
    try {
      await repository.commit(steps);
      return ok(null);
    } catch (error) {
      if (error instanceof CustomerWriteConflict) {
        return error.kind === "missing"
          ? fail("NOT_FOUND", MISSING_MESSAGE)
          : fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
      }
      logger.error("admin_customer_write_failed", { error });
      return fail("PERSISTENCE_FAILED", SAVE_FAILED_MESSAGE);
    }
  }

  async function allSummaries(): Promise<AdminCustomerSummary[]> {
    return (await repository.listCustomers()).map(toCustomerSummary);
  }

  /** Saves one staff-editable field, with the lock, the new version and the audit line. */
  async function saveField(options: {
    customerId: string;
    expectedVersion: number;
    actor: CustomerActor;
    action: AuditAction;
    set: Record<string, unknown>;
    remove?: string;
    changes: AuditSource["changes"];
  }): Promise<ServiceResult<AdminCustomer>> {
    const partition = await repository.getPartition(options.customerId);
    const meta = partition.find((item) => item.SK === "META");
    if (!meta) return fail("NOT_FOUND", MISSING_MESSAGE);
    if (versionOf(meta) !== options.expectedVersion) {
      return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
    }

    const at = now();
    const stamp = at.toISOString();
    const nextVersion = options.expectedVersion + 1;
    const names: Record<string, string> = { "#v": "version", "#u": "updated_at" };
    const values: Record<string, unknown> = { ":next": nextVersion, ":at": stamp };
    const assignments = ["#v = :next", "#u = :at"];

    Object.entries(options.set).forEach(([field, value], index) => {
      names[`#f${index}`] = field;
      values[`:f${index}`] = value;
      assignments.push(`#f${index} = :f${index}`);
    });

    let update = `SET ${assignments.join(", ")}`;
    if (options.remove) {
      names["#r"] = options.remove;
      update += " REMOVE #r";
    }

    const written = await commit([
      {
        kind: "update",
        key: keys.customer(options.customerId),
        update,
        names,
        values,
        condition:
          options.expectedVersion === 0
            ? { expression: "attribute_exists(PK) AND attribute_not_exists(#v)" }
            : { expression: "#v = :v", values: { ":v": options.expectedVersion } },
        onConflict: "version",
      },
      auditStep(options.actor, options.action, options.customerId, options.changes, at),
    ]);
    if (!written.success) return written;

    const next: Item = { ...meta, ...options.set, version: nextVersion, updated_at: stamp };
    if (options.remove) delete next[options.remove];
    return ok(toAdminCustomer(next));
  }

  /** Orders still holding this customer's data, from the links, with their own partitions. */
  async function loadLinkedOrders(links: Item[], customerId: string): Promise<Item[][]> {
    const partitions: Item[][] = [];

    for (let index = 0; index < links.length; index += 10) {
      const batch = links.slice(index, index + 10);
      const loaded = await Promise.all(
        batch.map((link) => repository.getOrderPartition(String(link.order_id))),
      );
      partitions.push(
        ...loaded.filter((items) =>
          items.some((item) => item.SK === "META" && item.customer_id === customerId),
        ),
      );
    }

    return partitions;
  }

  /** The steps that remove one order's personal data and unlink it from the customer. */
  function eraseOrderSteps(partition: Item[], customerId: string, at: string): CustomerWriteStep[] {
    const order = partition.find((item) => item.SK === "META") as Item;

    const set: Record<string, unknown> = {
      customer_name: ERASED_MARKER,
      email: ERASED_MARKER,
      phone: ERASED_MARKER,
      address: ERASED_MARKER,
      city: ERASED_MARKER,
      state: ERASED_MARKER,
      zip_code: ERASED_MARKER,
      country: ERASED_MARKER,
      erased_at: at,
      updated_at: at,
    };
    // Only what exists: an order with no apartment or note does not gain one.
    if (typeof order.apartment === "string") set.apartment = ERASED_MARKER;
    if (typeof order.notes === "string") set.notes = ERASED_MARKER;

    const names: Record<string, string> = { "#cid": "customer_id", "#v": "version" };
    const values: Record<string, unknown> = { ":cid": customerId, ":one": 1 };
    const assignments: string[] = [];
    Object.entries(set).forEach(([field, value], index) => {
      names[`#f${index}`] = field;
      values[`:f${index}`] = value;
      assignments.push(`#f${index} = :f${index}`);
    });

    const steps: CustomerWriteStep[] = [
      {
        kind: "update",
        key: keys.order(String(order.id)),
        update: `SET ${assignments.join(", ")} REMOVE #cid ADD #v :one`,
        names,
        values,
        condition: { expression: "#cid = :cid" },
        onConflict: "missing",
      },
      {
        kind: "delete",
        key: keys.customerOrder(customerId, String(order.created_at), String(order.id)),
      },
    ];

    // A provider's error text can contain the address the email was sent to.
    for (const item of partition) {
      if (
        String(item.SK).startsWith("NOTIF#") &&
        typeof item.error_message === "string" &&
        item.error_message
      ) {
        steps.push({
          kind: "update",
          key: { PK: String(item.PK), SK: String(item.SK) },
          update: "REMOVE #err",
          names: { "#err": "error_message" },
          condition: { expression: "attribute_exists(PK)" },
          onConflict: "missing",
        });
      }
    }

    return steps;
  }

  return {
    async list(query) {
      const all = await allSummaries();
      return { customers: applyCustomerQuery(all, query), tags: tagsInUse(all) };
    },

    async getDetail(customerId) {
      const partition = await repository.getPartition(customerId);
      const meta = partition.find((item) => item.SK === "META");
      if (!meta) return null;

      const orders = partition
        .filter((item) => String(item.SK).startsWith(CUSTOMER_SK.order))
        .map(toCustomerOrderRow)
        // The sort key starts with the date, so the partition lists oldest first.
        .reverse();

      return { customer: toAdminCustomer(meta), orders };
    },

    async summarize() {
      const visible = (await allSummaries()).filter((customer) => customer.inquiryCount > 0);
      const month = now().toISOString().slice(0, 7);

      return {
        total: visible.length,
        newThisMonth: visible.filter((customer) => customer.firstInquiryAt.startsWith(month))
          .length,
      };
    },

    async saveNotes(customerId, rawBody, expectedVersion, actor) {
      const parsed = customerNotesSchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail("VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Check the note.", {
          fieldErrors: { notes: parsed.error.issues.map((issue) => issue.message) },
        });
      }

      const empty = parsed.data.length === 0;

      return saveField({
        customerId,
        expectedVersion,
        actor,
        action: "customer_notes_updated",
        set: empty ? {} : { notes: parsed.data },
        remove: empty ? "notes" : undefined,
        // The note's text is never logged: only whether there is one now.
        changes: { notes: { from: null, to: empty ? "cleared" : "saved" } },
      });
    },

    async saveTags(customerId, rawTags, expectedVersion, actor) {
      const parsed = tagsSchema.safeParse(rawTags);
      if (!parsed.success) {
        return fail("VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Check the tags.", {
          fieldErrors: { tags: parsed.error.issues.map((issue) => issue.message) },
        });
      }

      return saveField({
        customerId,
        expectedVersion,
        actor,
        action: "customer_tags_updated",
        set: { tags: parsed.data },
        // Tag text is staff-typed and could hold a name: the log keeps the count.
        changes: { tags: { from: null, to: parsed.data.length } },
      });
    },

    async exportCsv(query, actor) {
      let customers: AdminCustomerSummary[];
      try {
        customers = applyCustomerQuery(await allSummaries(), query);
      } catch (error) {
        logger.error("admin_customer_export_failed", { error });
        return fail("PERSISTENCE_FAILED", "Unable to prepare the export. Please try again.");
      }

      // The file leaves only after the entry is written: no unlogged export of personal data.
      const written = await commit([
        auditStep(
          actor,
          "customers_exported",
          undefined,
          { customers: { from: null, to: customers.length } },
          now(),
        ),
      ]);
      if (!written.success) return written;

      return ok({ csv: customersToCsv(customers), count: customers.length });
    },

    async recalculate(customerId, actor) {
      const partition = await repository.getPartition(customerId);
      const meta = partition.find((item) => item.SK === "META");
      if (!meta) return fail("NOT_FOUND", MISSING_MESSAGE);

      const links = partition.filter((item) => String(item.SK).startsWith(CUSTOMER_SK.order));
      const counters = { inquiries: 0, inquiredCents: 0, completed: 0, completedCents: 0 };
      let first = "";
      let last = "";
      const fixes: CustomerWriteStep[] = [];

      for (const link of links) {
        const order = await repository.getOrderItem(String(link.order_id));
        // An order that is gone, or no longer this customer's (erased), counts for nothing.
        if (!order || order.customer_id !== customerId) continue;

        const createdAt = String(order.created_at);
        const state = {
          status: String(order.status ?? "new"),
          hidden: typeof order.deleted_at === "string",
          totalCents: Number(order.total_cents ?? 0),
        };
        const counted = contribution(state);
        counters.inquiries += counted.inquiries;
        counters.inquiredCents += counted.inquiredCents;
        counters.completed += counted.completed;
        counters.completedCents += counted.completedCents;
        if (!first || createdAt < first) first = createdAt;
        if (!last || createdAt > last) last = createdAt;

        if (
          link.status !== state.status ||
          link.hidden !== state.hidden ||
          link.total_cents !== state.totalCents
        ) {
          fixes.push({
            kind: "update",
            key: { PK: String(link.PK), SK: String(link.SK) },
            update: "SET #s = :s, #h = :h, #t = :t",
            names: { "#s": "status", "#h": "hidden", "#t": "total_cents" },
            values: { ":s": state.status, ":h": state.hidden, ":t": state.totalCents },
            condition: { expression: "attribute_exists(PK)" },
            onConflict: "missing",
          });
        }
      }

      for (let index = 0; index < fixes.length; index += RECALCULATE_LINKS_PER_TRANSACTION) {
        const written = await commit(fixes.slice(index, index + RECALCULATE_LINKS_PER_TRANSACTION));
        if (!written.success) return written;
      }

      const at = now();
      const names: Record<string, string> = {
        "#ic": "inquiry_count",
        "#iq": "inquired_cents",
        "#cc": "completed_count",
        "#cq": "completed_cents",
        "#u": "updated_at",
      };
      const values: Record<string, unknown> = {
        ":ic": counters.inquiries,
        ":iq": counters.inquiredCents,
        ":cc": counters.completed,
        ":cq": counters.completedCents,
        ":u": at.toISOString(),
      };
      let update = "SET #ic = :ic, #iq = :iq, #cc = :cc, #cq = :cq, #u = :u";

      if (first && last) {
        names["#fi"] = "first_inquiry_at";
        names["#li"] = "last_inquiry_at";
        names["#sk"] = "GSI1SK";
        values[":fi"] = first;
        values[":li"] = last;
        values[":sk"] = customerSortKey(last, customerId);
        update += ", #fi = :fi, #li = :li, #sk = :sk";
      }

      return commit([
        {
          kind: "update",
          key: keys.customer(customerId),
          update,
          names,
          values,
          condition: { expression: "attribute_exists(PK)" },
          onConflict: "missing",
        },
        auditStep(
          actor,
          "customer_totals_recalculated",
          customerId,
          { inquiries: { from: Number(meta.inquiry_count ?? 0), to: counters.inquiries } },
          at,
        ),
      ]);
    },

    /**
     * Erase on request (D49). Irreversible. In order:
     *
     * 1. Delete the lookup guard, so an inquiry from this email from now on makes a new customer.
     *    An inquiry already in flight is refused by its check on the guard and tries again.
     * 2. Per order (in transactions of up to 20): replace name, email, phone, address and the
     *    customer's own inquiry note with the erased marker, clear the provider error text of its
     *    notifications, take its `customer_id` off and delete its link. Order numbers, lines and
     *    totals stay; staff notes stay (the confirm step warns to check them).
     * 3. Delete the customer item and write the audit entry (the customer's id and a count).
     *
     * Every step can be run again after a failure: each one only touches what still holds data.
     */
    async erase(customerId, actor) {
      const partition = await repository.getPartition(customerId);
      const meta = partition.find((item) => item.SK === "META");
      if (!meta) return fail("NOT_FOUND", MISSING_MESSAGE);

      try {
        const links = partition.filter((item) => String(item.SK).startsWith(CUSTOMER_SK.order));
        const orders = await loadLinkedOrders(links, customerId);
        const at = now();

        const guard = await commit([
          { kind: "delete", key: keys.customerKey(keyOf(String(meta.email ?? ""))) },
        ]);
        if (!guard.success) return guard;

        for (let index = 0; index < orders.length; index += ERASE_ORDERS_PER_TRANSACTION) {
          const steps = orders
            .slice(index, index + ERASE_ORDERS_PER_TRANSACTION)
            .flatMap((order) => eraseOrderSteps(order, customerId, at.toISOString()));
          const written = await commit(steps);
          if (!written.success) return written;
        }

        // Links of orders that no longer belong to this customer have nothing left to point at.
        const strays = links.filter(
          (link) => !orders.some((order) => order[0]?.PK === `ORDER#${String(link.order_id)}`),
        );
        for (let index = 0; index < strays.length; index += MAX_TRANSACTION_ITEMS - 5) {
          const written = await commit(
            strays
              .slice(index, index + MAX_TRANSACTION_ITEMS - 5)
              .map((link): CustomerWriteStep => ({
                kind: "delete",
                key: { PK: String(link.PK), SK: String(link.SK) },
              })),
          );
          if (!written.success) return written;
        }

        const done = await commit([
          { kind: "delete", key: keys.customer(customerId) },
          auditStep(
            actor,
            "customer_erased",
            customerId,
            { orders: { from: null, to: orders.length } },
            at,
          ),
        ]);
        if (!done.success) return done;

        return ok({ orders: orders.length });
      } catch (error) {
        logger.error("admin_customer_erase_failed", { error });
        return fail(
          "PERSISTENCE_FAILED",
          "The erase did not finish. Nothing is lost: run it again to complete it.",
        );
      }
    },
  };
}
