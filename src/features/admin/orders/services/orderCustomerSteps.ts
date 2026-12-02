import type { OrderWriteStep } from "@/features/admin/orders/services/orderAdmin.repository";
import { keys, type Item } from "@/lib/dynamodb/entities";

/**
 * Keeps a customer's totals right when an order changes (D49, ADR-045). The steps go into the same
 * transaction as the order change, so the order and its customer never disagree.
 *
 * An order counts toward the customer only while it is visible (not hidden as test or spam):
 * once as an inquiry, and again as completed when its status is `completed`. Every change is the
 * difference between what the order counted before and what it counts after, so the order's
 * version condition in the same transaction is what makes the arithmetic safe.
 *
 * Orders without a `customer_id` (from before customers existed, or erased) have nothing to keep.
 */

const COMPLETED = "completed";

interface Counted {
  inquiries: number;
  inquiredCents: number;
  completed: number;
  completedCents: number;
}

/** What an order adds to its customer's counters in a given state. */
export function contribution(state: {
  status: string;
  hidden: boolean;
  totalCents: number;
}): Counted {
  if (state.hidden) return { inquiries: 0, inquiredCents: 0, completed: 0, completedCents: 0 };
  const done = state.status === COMPLETED;

  return {
    inquiries: 1,
    inquiredCents: state.totalCents,
    completed: done ? 1 : 0,
    completedCents: done ? state.totalCents : 0,
  };
}

function customerIdOf(order: Item): string | null {
  return typeof order.customer_id === "string" && order.customer_id ? order.customer_id : null;
}

interface OrderChange {
  status: string;
  hidden: boolean;
}

function stateOf(order: Item, totalCents: number): OrderChange & { totalCents: number } {
  return {
    status: String(order.status ?? "new"),
    hidden: typeof order.deleted_at === "string",
    totalCents,
  };
}

/** The link's and the customer's steps for an order moving to `after`. Empty with no customer. */
function stepsFor(order: Item, after: OrderChange, at: string): OrderWriteStep[] {
  const customerId = customerIdOf(order);
  if (!customerId) return [];

  const totalCents = Number(order.total_cents ?? 0);
  const before = contribution(stateOf(order, totalCents));
  const next = contribution({ ...after, totalCents });

  const steps: OrderWriteStep[] = [
    {
      kind: "update",
      key: keys.customerOrder(customerId, String(order.created_at), String(order.id)),
      update: "SET #status = :status, #hidden = :hidden",
      names: { "#status": "status", "#hidden": "hidden" },
      values: { ":status": after.status, ":hidden": after.hidden },
      condition: { expression: "attribute_exists(PK)" },
      onConflict: "customer",
    },
  ];

  const delta = {
    ic: next.inquiries - before.inquiries,
    iq: next.inquiredCents - before.inquiredCents,
    cc: next.completed - before.completed,
    cq: next.completedCents - before.completedCents,
  };

  if (Object.values(delta).some((value) => value !== 0)) {
    steps.push({
      kind: "update",
      key: keys.customer(customerId),
      update: "SET #updated = :at ADD #ic :ic, #iq :iq, #cc :cc, #cq :cq",
      names: {
        "#updated": "updated_at",
        "#ic": "inquiry_count",
        "#iq": "inquired_cents",
        "#cc": "completed_count",
        "#cq": "completed_cents",
      },
      values: { ":at": at, ":ic": delta.ic, ":iq": delta.iq, ":cc": delta.cc, ":cq": delta.cq },
      condition: { expression: "attribute_exists(PK)" },
      onConflict: "customer",
    });
  }

  return steps;
}

/** Every status change updates the link; `completed` moves the completed totals. */
export function customerStepsForStatus(order: Item, to: string, at: string): OrderWriteStep[] {
  return stepsFor(order, { status: to, hidden: typeof order.deleted_at === "string" }, at);
}

/** Hiding takes the order out of both totals; restoring puts it back. */
export function customerStepsForHidden(order: Item, hidden: boolean, at: string): OrderWriteStep[] {
  return stepsFor(order, { status: String(order.status ?? "new"), hidden }, at);
}
