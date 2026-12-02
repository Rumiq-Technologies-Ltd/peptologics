import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/admin/services/audit.repository.dynamodb", () => ({ putAuditEntry: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import {
  contribution,
  customerStepsForHidden,
  customerStepsForStatus,
} from "@/features/admin/orders/services/orderCustomerSteps";
import {
  OrderWriteConflict,
  type OrderAdminRepository,
  type OrderWriteStep,
} from "@/features/admin/orders/services/orderAdmin.repository";
import { createOrderAdminService } from "@/features/admin/orders/services/orderAdmin.service";
import type { Item } from "@/lib/dynamodb/entities";

/**
 * A customer's totals follow every order change (D49): the same transaction moves the order, its
 * link and the customer's counters, by the difference between before and after.
 */

const AT = "2026-12-02T10:00:00.000Z";
const CUSTOMER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ORDER_ID = "11111111-1111-4111-8111-111111111111";

function order(over: Item = {}): Item {
  return {
    PK: `ORDER#${ORDER_ID}`,
    SK: "META",
    id: ORDER_ID,
    order_number: "PL-001001",
    customer_id: CUSTOMER,
    status: "new",
    total_cents: 9000,
    created_at: "2026-12-01T09:00:00.000Z",
    ...over,
  };
}

function customerDelta(steps: OrderWriteStep[]): Record<string, unknown> | undefined {
  const step = steps.find(
    (s) => s.kind === "update" && s.key.PK === `CUSTOMER#${CUSTOMER}` && s.key.SK === "META",
  );
  return step && step.kind === "update" ? step.values : undefined;
}

describe("contribution", () => {
  it("counts a visible order as an inquiry, and as completed only when completed", () => {
    expect(contribution({ status: "new", hidden: false, totalCents: 500 })).toEqual({
      inquiries: 1,
      inquiredCents: 500,
      completed: 0,
      completedCents: 0,
    });
    expect(contribution({ status: "completed", hidden: false, totalCents: 500 })).toMatchObject({
      inquiries: 1,
      completed: 1,
      completedCents: 500,
    });
  });

  it("counts a hidden order in neither", () => {
    expect(contribution({ status: "completed", hidden: true, totalCents: 500 })).toEqual({
      inquiries: 0,
      inquiredCents: 0,
      completed: 0,
      completedCents: 0,
    });
  });
});

describe("customerStepsForStatus", () => {
  it("adds the order to the completed totals when it becomes completed", () => {
    const steps = customerStepsForStatus(order(), "completed", AT);

    expect(customerDelta(steps)).toMatchObject({ ":ic": 0, ":iq": 0, ":cc": 1, ":cq": 9000 });
  });

  it("takes it out again when it leaves completed", () => {
    const steps = customerStepsForStatus(order({ status: "completed" }), "contacted", AT);

    expect(customerDelta(steps)).toMatchObject({ ":cc": -1, ":cq": -9000 });
  });

  it("updates only the link, on EVERY status change, when no total moves", () => {
    const steps = customerStepsForStatus(order(), "contacted", AT);

    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      kind: "update",
      key: { PK: `CUSTOMER#${CUSTOMER}`, SK: "ORDER#2026-12-01T09:00:00.000Z#" + ORDER_ID },
      values: { ":status": "contacted", ":hidden": false },
    });
  });

  it("leaves the totals alone for a hidden order", () => {
    const hidden = order({ deleted_at: AT });

    expect(customerDelta(customerStepsForStatus(hidden, "completed", AT))).toBeUndefined();
  });

  it("has nothing to keep for an order with no customer", () => {
    expect(customerStepsForStatus(order({ customer_id: undefined }), "completed", AT)).toEqual([]);
  });

  it("refuses to run against a link or customer that is missing", () => {
    const steps = customerStepsForStatus(order(), "completed", AT);

    expect(steps.every((step) => step.onConflict === "customer")).toBe(true);
    expect(steps.every((step) => step.kind === "update" && step.condition?.expression)).toBe(true);
  });
});

describe("customerStepsForHidden", () => {
  it("takes a visible order out of both totals when hidden", () => {
    const steps = customerStepsForHidden(order({ status: "completed" }), true, AT);

    expect(customerDelta(steps)).toMatchObject({
      ":ic": -1,
      ":iq": -9000,
      ":cc": -1,
      ":cq": -9000,
    });
    expect(steps[0]).toMatchObject({ values: { ":status": "completed", ":hidden": true } });
  });

  it("puts a hidden order back into both totals when restored", () => {
    const steps = customerStepsForHidden(order({ status: "new", deleted_at: AT }), false, AT);

    expect(customerDelta(steps)).toMatchObject({ ":ic": 1, ":iq": 9000, ":cc": 0, ":cq": 0 });
  });
});

/** The same steps travel in the order's own transaction, beside the audit item. */
describe("the admin order service", () => {
  function setup(item: Item) {
    const commits: OrderWriteStep[][] = [];
    const repository = {
      getOrderItem: vi.fn(async () => item),
      commit: vi.fn(async (steps: readonly OrderWriteStep[]) => {
        commits.push([...steps]);
      }),
    } as unknown as OrderAdminRepository;
    const service = createOrderAdminService({ repository, now: () => new Date(AT) });
    return { service, commits, repository };
  }

  const ACTOR = { email: "editor@example.com", role: "editor" as const, requestId: "r" };

  it("writes the order, its link, the customer's counters and the audit item in ONE transaction", async () => {
    const { service, commits } = setup(order());

    const result = await service.changeStatus(ORDER_ID, "completed", 0, ACTOR);

    expect(result.success).toBe(true);
    expect(commits).toHaveLength(1);
    const keys = commits[0]?.map((step) => (step.kind === "put" ? step.item.PK : step.key?.PK));
    expect(keys?.[0]).toBe(`ORDER#${ORDER_ID}`);
    expect(keys).toContain(`CUSTOMER#${CUSTOMER}`);
    expect(commits[0]?.at(-1)).toMatchObject({ kind: "put", item: { entity: "audit" } });
  });

  it("hides and restores with the same one-transaction totals", async () => {
    const hide = setup(order());
    await hide.service.hide(ORDER_ID, 0, ACTOR);
    expect(customerDelta(hide.commits[0] ?? [])).toMatchObject({ ":ic": -1 });

    const restore = setup(order({ deleted_at: AT }));
    await restore.service.restore(ORDER_ID, 0, ACTOR);
    expect(customerDelta(restore.commits[0] ?? [])).toMatchObject({ ":ic": 1 });
  });

  it("explains a missing customer record plainly instead of saving half a change", async () => {
    const { service, repository } = setup(order());
    vi.mocked(repository.commit).mockRejectedValue(new OrderWriteConflict("customer"));

    const result = await service.changeStatus(ORDER_ID, "completed", 0, ACTOR);

    expect(result).toMatchObject({ success: false, code: "PERSISTENCE_FAILED" });
    expect(result.success ? "" : result.message).toMatch(/recalculate/i);
  });
});
