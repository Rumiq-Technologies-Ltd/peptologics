import { describe, expect, it, vi } from "vitest";

import { createDiscountAdminService } from "@/features/admin/discounts/services/discountAdmin.service";
import {
  FakeDiscountRepository,
  FIXED_NOW,
  makeDiscountItem,
} from "@/features/discounts/services/discount.fixtures";
import {
  DiscountWriteConflict,
  type DiscountWriteStep,
} from "@/features/discounts/services/discount.repository";
import type { DiscountInput } from "@/features/discounts/validation/discount.schema";

// The audit builder imports the DynamoDB client; these tests never reach it.
vi.mock("@/lib/dynamodb/client.server", () => ({
  getDocumentClient: () => ({}),
  getTableName: () => "test-table",
}));

const actor = { email: "owner@example.com", role: "owner" as const, requestId: "req-1" };

function valid(overrides: Partial<DiscountInput> = {}): DiscountInput {
  return {
    method: "code",
    code: "Lab.10",
    label: "10% off your order",
    announcement: "",
    kind: "order",
    valueType: "percent",
    value: 10,
    targets: [],
    minimum: "none",
    oncePerCustomer: false,
    startsAt: "2026-12-10T00:00:00.000Z",
    endsAt: "",
    ...overrides,
  };
}

function setup(repo = new FakeDiscountRepository()) {
  const service = createDiscountAdminService({
    repository: repo,
    now: () => FIXED_NOW,
    newId: () => "11111111-1111-4111-8111-111111111111",
  });
  return { service, repo };
}

const lastSteps = (repo: FakeDiscountRepository): readonly DiscountWriteStep[] =>
  repo.commits.at(-1) ?? [];

describe("create", () => {
  it("writes the discount, its code guard and its audit item in one transaction", async () => {
    const { service, repo } = setup();

    const result = await service.create(valid(), actor);

    expect(result.success).toBe(true);
    expect(repo.commits).toHaveLength(1);

    const puts = lastSteps(repo).flatMap((step) => ("item" in step ? [step.item] : []));
    expect(puts).toHaveLength(3);

    const discount = puts[0];
    expect(discount).toMatchObject({
      PK: "DISCOUNT#11111111-1111-4111-8111-111111111111",
      SK: "META",
      GSI1PK: "DISCOUNTS",
      code: "LAB10",
      code_display: "Lab.10",
      version: 1,
      use_count: 0,
      total_discount_cents: 0,
      turned_off: false,
    });
    expect(puts[1]).toMatchObject({ PK: "DISCOUNTCODE#LAB10", SK: "GUARD" });
    expect(puts[2]).toMatchObject({ action: "discount_created" });

    // The guard is claimed only if free, and a refusal means "code taken".
    expect(lastSteps(repo)[1]).toMatchObject({
      condition: { expression: "attribute_not_exists(PK)" },
      onConflict: "code_taken",
    });
  });

  it("stores money as integer cents and dates as ISO instants", async () => {
    const { service, repo } = setup();

    await service.create(
      valid({
        method: "automatic",
        valueType: "fixed",
        value: 12.5,
        minimum: "spend",
        minSpend: 150,
        maxUses: 5,
        startsAt: "2026-12-10T10:00:00+05:00",
      }),
      actor,
    );

    const [discount] = lastSteps(repo).flatMap((step) => ("item" in step ? [step.item] : []));
    expect(discount).toMatchObject({
      value: 1250,
      min_spend_cents: 15_000,
      max_uses: 5,
      starts_at: "2026-12-10T05:00:00.000Z",
    });
    // An automatic discount has no code and no guard.
    expect(discount?.code).toBeUndefined();
    expect(lastSteps(repo)).toHaveLength(2);
  });

  it("stores one strength by its product id and every strength by name only", async () => {
    const { service, repo } = setup();

    await service.create(
      valid({
        method: "automatic",
        kind: "products",
        targets: [
          {
            productName: "BPC-157",
            productId: "11111111-aaaa-4aaa-8aaa-111111111111",
            strengthMg: 10,
          },
          { productName: "PL3", productId: null, strengthMg: null },
        ],
      }),
      actor,
    );

    const [discount] = lastSteps(repo).flatMap((step) => ("item" in step ? [step.item] : []));
    expect(discount?.targets).toEqual([
      {
        product_name: "BPC-157",
        product_id: "11111111-aaaa-4aaa-8aaa-111111111111",
        strength_mg: 10,
      },
      { product_name: "PL3" },
    ]);
  });

  it("keeps no display spelling when the typed code is already canonical", async () => {
    const { service, repo } = setup();
    await service.create(valid({ code: "LAB10" }), actor);
    const [discount] = lastSteps(repo).flatMap((step) => ("item" in step ? [step.item] : []));
    expect(discount?.code_display).toBeUndefined();
  });

  it.each([
    ["a code that is too short", valid({ code: "A" }), "code"],
    ["a percentage over 100", valid({ value: 150 }), "value"],
    ["a fractional percentage", valid({ value: 12.5 }), "value"],
    ["a products discount with no products", valid({ kind: "products" }), "targets"],
    ["a minimum spend left empty", valid({ minimum: "spend" }), "minSpend"],
    ["an end before the start", valid({ endsAt: "2026-12-09T00:00:00.000Z" }), "endsAt"],
    [
      "a fixed amount with sub-cent precision",
      valid({ valueType: "fixed", value: 1.005 }),
      "value",
    ],
    ["a limit of zero", valid({ maxUses: 0 }), "maxUses"],
  ])("refuses %s, naming the field", async (_name, input, field) => {
    const { service, repo } = setup();

    const result = await service.create(input, actor);

    expect(result).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    expect(result.success === false && Object.keys(result.fieldErrors ?? {})).toContain(field);
    expect(repo.commits).toHaveLength(0);
  });

  it("maps a taken code to a field error on the code", async () => {
    const { service, repo } = setup();
    repo.commit = async () => {
      throw new DiscountWriteConflict("code_taken");
    };

    const result = await service.create(valid(), actor);

    expect(result).toMatchObject({
      success: false,
      code: "VALIDATION_FAILED",
      fieldErrors: { code: ["Another discount already uses that code."] },
    });
  });
});

describe("update", () => {
  const stored = () =>
    makeDiscountItem({
      id: "11111111-1111-4111-8111-111111111111",
      method: "code",
      code: "LAB10",
      use_count: 7,
      total_discount_cents: 4200,
      version: 3,
    });

  it("refuses an edit made from an older version, writing nothing", async () => {
    const { service, repo } = setup(new FakeDiscountRepository([stored()]));

    const result = await service.update("11111111-1111-4111-8111-111111111111", 2, valid(), actor);

    expect(result).toMatchObject({ success: false, code: "VERSION_CONFLICT" });
    expect(repo.commits).toHaveLength(0);
  });

  it("changes the code by freeing the old guard and claiming the new one in the same transaction", async () => {
    const { service, repo } = setup(new FakeDiscountRepository([stored()]));

    const result = await service.update(
      "11111111-1111-4111-8111-111111111111",
      3,
      valid({ code: "SPRING20" }),
      actor,
    );

    expect(result.success).toBe(true);
    const steps = lastSteps(repo);
    expect(steps).toHaveLength(4); // update, delete old, put new, audit
    expect(steps[0]).toMatchObject({
      kind: "update",
      key: { PK: "DISCOUNT#11111111-1111-4111-8111-111111111111" },
    });
    expect(steps[1]).toMatchObject({ kind: "delete", key: { PK: "DISCOUNTCODE#LAB10" } });
    expect(steps[2]).toMatchObject({
      item: { PK: "DISCOUNTCODE#SPRING20" },
      onConflict: "code_taken",
    });
  });

  it("never writes the usage counters or version-bumps past the one it was given", async () => {
    const { service, repo } = setup(new FakeDiscountRepository([stored()]));

    await service.update(
      "11111111-1111-4111-8111-111111111111",
      3,
      valid({ label: "New name" }),
      actor,
    );

    const update = lastSteps(repo)[0];
    if (update?.kind !== "update") throw new Error("expected an update step");
    const names = Object.values(update.names ?? {});
    expect(names).not.toContain("use_count");
    expect(names).not.toContain("total_discount_cents");
    expect(Object.values(update.values ?? {})).toContain(4);
    expect(update.condition?.values).toEqual({ ":v": 3 });
  });

  it("writes nothing when nothing changed", async () => {
    const repo = new FakeDiscountRepository([stored()]);
    const { service } = setup(repo);

    const result = await service.update(
      "11111111-1111-4111-8111-111111111111",
      3,
      valid({
        code: "LAB10",
        label: "10% off your order",
        startsAt: "2026-12-01T00:00:00.000Z",
      }),
      actor,
    );

    expect(result.success).toBe(true);
    expect(repo.commits).toHaveLength(0);
  });

  it("says the discount is gone when it does not exist", async () => {
    const { service } = setup();
    expect(
      await service.update("11111111-1111-4111-8111-111111111111", 1, valid(), actor),
    ).toMatchObject({
      success: false,
      code: "NOT_FOUND",
    });
  });
});

describe("turn off and on", () => {
  const stored = () => makeDiscountItem({ id: "11111111-1111-4111-8111-111111111111", version: 2 });

  it("turns off with an audit entry, and back on", async () => {
    const { service, repo } = setup(new FakeDiscountRepository([stored()]));

    await service.setTurnedOff("11111111-1111-4111-8111-111111111111", 2, true, actor);
    expect(lastSteps(repo)[0]).toMatchObject({
      kind: "update",
      values: expect.objectContaining({ ":off": true, ":next": 3 }),
    });
    expect(lastSteps(repo)[1]).toMatchObject({ item: { action: "discount_turned_off" } });

    await service.setTurnedOff("11111111-1111-4111-8111-111111111111", 2, false, actor);
    expect(lastSteps(repo)[1]).toMatchObject({ item: { action: "discount_turned_on" } });
  });

  it("records the change itself, turned_off false to true and back, not the unchanged name", async () => {
    const { service, repo } = setup(new FakeDiscountRepository([stored()]));

    await service.setTurnedOff("11111111-1111-4111-8111-111111111111", 2, true, actor);
    expect(lastSteps(repo)[1]).toMatchObject({
      item: { changes: { turned_off: { from: false, to: true } } },
    });

    await service.setTurnedOff("11111111-1111-4111-8111-111111111111", 2, false, actor);
    expect(lastSteps(repo)[1]).toMatchObject({
      item: { changes: { turned_off: { from: true, to: false } } },
    });
  });

  it("refuses a stale version", async () => {
    const { service } = setup(new FakeDiscountRepository([stored()]));
    expect(
      await service.setTurnedOff("11111111-1111-4111-8111-111111111111", 1, true, actor),
    ).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });
  });

  it("keeps the audit entry free of customer data", async () => {
    const { service, repo } = setup(new FakeDiscountRepository([stored()]));
    await service.setTurnedOff("11111111-1111-4111-8111-111111111111", 2, true, actor);
    expect(JSON.stringify(lastSteps(repo)[1])).not.toMatch(/@(?!example\.com)/);
  });
});

describe("list", () => {
  it("returns every discount newest first with its status for now", async () => {
    const repo = new FakeDiscountRepository([
      makeDiscountItem({ id: "a", created_at: "2026-12-01T00:00:00.000Z" }),
      makeDiscountItem({ id: "b", created_at: "2026-12-05T00:00:00.000Z", turned_off: true }),
      makeDiscountItem({
        id: "c",
        created_at: "2026-12-03T00:00:00.000Z",
        ends_at: "2026-12-04T00:00:00.000Z",
      }),
    ]);
    const { service } = setup(repo);

    const list = await service.list(FIXED_NOW);
    expect(list.map((d) => [d.id, d.status])).toEqual([
      ["b", "turned_off"],
      ["c", "expired"],
      ["a", "active"],
    ]);
  });
});
