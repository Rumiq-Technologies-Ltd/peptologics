import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { validPayload } from "@/features/inquiry/services/order.fixtures";
import { createDynamoOrderRepository } from "@/features/inquiry/services/order.repository.dynamodb";
import { DatabaseError } from "@/lib/errors";

vi.mock("@/lib/dynamodb/client.server", async () => {
  const { DynamoDBClient: Base } = await import("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient: Doc } = await import("@aws-sdk/lib-dynamodb");
  const client = Doc.from(new Base({ region: "us-east-1" }));
  return { getDocumentClient: () => client, getTableName: () => "test-table" };
});

/**
 * The write path. What matters: one transaction carries the guard, the order, every line and
 * both pending notifications; a replay writes nothing; a concurrent duplicate returns the
 * winner instead of failing; and the counter starts so a fresh table issues PL-001000.
 */

let dynamo: ReturnType<typeof mockClient>;

beforeEach(() => {
  dynamo = mockClient(DynamoDBDocumentClient);
});

afterEach(() => {
  dynamo.restore();
});

describe("createDynamoOrderRepository.create", () => {
  it("writes guard, order, lines and both notifications in one transaction", async () => {
    dynamo.on(GetCommand).resolves({});
    dynamo.on(UpdateCommand).resolves({ Attributes: { seq: 1000 } });
    dynamo.on(TransactWriteCommand).resolves({});

    const receipt = await createDynamoOrderRepository().create(validPayload());

    expect(receipt).toMatchObject({ orderNumber: "PL-001000", created: true });

    const counter = dynamo.commandCalls(UpdateCommand)[0]?.args[0].input;
    expect(counter?.UpdateExpression).toBe("SET seq = if_not_exists(seq, :start) + :one");
    expect(counter?.ExpressionAttributeValues).toEqual({ ":start": 999, ":one": 1 });

    const writes = dynamo.commandCalls(TransactWriteCommand);
    expect(writes).toHaveLength(1);

    const puts = writes[0]?.args[0].input.TransactItems?.flatMap((entry) =>
      entry.Put ? [entry.Put] : [],
    );
    // 1 guard + 1 order + 1 line + 2 notifications + the customer's lookup guard and order link
    expect(puts).toHaveLength(7);
    expect(puts?.[0]?.Item).toMatchObject({ SK: "GUARD", order_number: "PL-001000" });
    expect(puts?.every((put) => put?.ConditionExpression === "attribute_not_exists(PK)")).toBe(
      true,
    );

    const sortKeys = puts?.map((put) => put?.Item?.SK);
    expect(sortKeys).toEqual(
      expect.arrayContaining(["META", "NOTIF#email", "NOTIF#customer_email"]),
    );
    expect(sortKeys?.filter((key) => String(key).startsWith("ITEM#"))).toHaveLength(1);

    const notifications = puts?.filter((put) => String(put?.Item?.SK).startsWith("NOTIF#"));
    expect(notifications?.every((put) => put?.Item?.status === "pending")).toBe(true);
    expect(notifications?.every((put) => put?.Item?.GSI3PK === "NOTIF_OPEN")).toBe(true);
  });

  it("returns the original order and writes nothing when the key was already used", async () => {
    dynamo.on(GetCommand).resolves({
      Item: { order_id: "existing-id", order_number: "PL-001007" },
    });

    const receipt = await createDynamoOrderRepository().create(validPayload());

    expect(receipt).toEqual({ orderId: "existing-id", orderNumber: "PL-001007", created: false });
    expect(dynamo.commandCalls(UpdateCommand)).toHaveLength(0);
    expect(dynamo.commandCalls(TransactWriteCommand)).toHaveLength(0);
  });

  it("returns the winner when a concurrent duplicate commits first", async () => {
    dynamo
      .on(GetCommand)
      .resolvesOnce({})
      .resolves({ Item: { order_id: "winner-id", order_number: "PL-001001" } });
    dynamo.on(UpdateCommand).resolves({ Attributes: { seq: 1002 } });
    dynamo.on(TransactWriteCommand).rejects(
      new TransactionCanceledException({
        message: "cancelled",
        $metadata: {},
        CancellationReasons: [{ Code: "ConditionalCheckFailed" }, { Code: "None" }],
      }),
    );

    const receipt = await createDynamoOrderRepository().create(validPayload());

    expect(receipt).toEqual({ orderId: "winner-id", orderNumber: "PL-001001", created: false });
  });

  it("fails with a DatabaseError when the transaction is cancelled for any other reason", async () => {
    dynamo.on(GetCommand).resolves({});
    dynamo.on(UpdateCommand).resolves({ Attributes: { seq: 1000 } });
    dynamo.on(TransactWriteCommand).rejects(
      new TransactionCanceledException({
        message: "cancelled",
        $metadata: {},
        CancellationReasons: [{ Code: "None" }, { Code: "ConditionalCheckFailed" }],
      }),
    );

    await expect(createDynamoOrderRepository().create(validPayload())).rejects.toBeInstanceOf(
      DatabaseError,
    );
  });

  it("refuses to write an order that breaks an old CHECK rule, before touching the table", async () => {
    const payload = validPayload({ subtotalCents: 1 });

    await expect(createDynamoOrderRepository().create(payload)).rejects.toThrow(
      /orders_subtotal_matches_items/,
    );
    expect(dynamo.calls()).toHaveLength(0);
  });

  it("wraps SDK failures so table details never reach the caller's message", async () => {
    dynamo.on(GetCommand).rejects(new Error("Requested resource not found: peptologics-prod"));

    const error = await createDynamoOrderRepository()
      .create(validPayload())
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(DatabaseError);
    expect((error as DatabaseError).publicMessage).not.toMatch(/peptologics/);
  });
});

/**
 * Discounts in the order's own transaction (D48). The limits are conditions on the same
 * `TransactWriteItems` as the order, so two inquiries at once cannot both pass a limit of 1.
 */
describe("createDynamoOrderRepository.create with a discount", () => {
  const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";

  function discountPayload(extra: Partial<Parameters<typeof validPayload>[0]> = {}) {
    return validPayload({
      couponCode: "LAB10",
      discountCents: 1000,
      discount: {
        id: "d1",
        method: "code",
        kind: "order",
        valueType: "percent",
        value: 10,
        code: "LAB10",
        label: "10% off your order",
        amountCents: 1000,
        lineDiscounts: { [PRODUCT_ID]: 1000 },
        oncePerCustomer: false,
      },
      ...extra,
    });
  }

  function touchesDiscount(items: { Update?: { Key?: unknown } }[]): boolean {
    return items.some((entry) => String(JSON.stringify(entry.Update?.Key)).includes("DISCOUNT#"));
  }

  function setup(): void {
    dynamo.on(GetCommand).resolves({});
    dynamo.on(UpdateCommand).resolves({ Attributes: { seq: 1000 } });
    dynamo.on(TransactWriteCommand).resolves({});
  }

  it("adds one conditional update on the discount and snapshots it on the order and its line", async () => {
    setup();

    const receipt = await createDynamoOrderRepository().create(discountPayload());
    expect(receipt).toMatchObject({ created: true, discountDropped: false });

    const items = dynamo.commandCalls(TransactWriteCommand)[0]?.args[0].input.TransactItems ?? [];
    // 5 order items + 1 discount update + 3 customer steps.
    expect(items).toHaveLength(9);

    const update = items[5]?.Update;
    expect(update?.Key).toEqual({ PK: "DISCOUNT#d1", SK: "META" });
    expect(update?.UpdateExpression).toContain("ADD use_count :one, total_discount_cents :amount");
    expect(update?.ExpressionAttributeValues).toMatchObject({ ":amount": 1000, ":code": "LAB10" });
    expect(update?.ConditionExpression).toContain("use_count < max_uses");
    expect(update?.ConditionExpression).toContain("turned_off = :false");
    expect(update?.ConditionExpression).toContain("ends_at > :now");
    expect(update?.ConditionExpression).toContain("code = :code");

    const puts = items.flatMap((entry) => (entry.Put ? [entry.Put.Item] : []));
    const order = puts.find((item) => item?.SK === "META");
    expect(order).toMatchObject({
      discount_id: "d1",
      discount_label: "10% off your order",
      discount_cents: 1000,
      total_cents: 9000,
      coupon_code: "LAB10",
    });
    expect(puts.find((item) => String(item?.SK).startsWith("ITEM#"))).toMatchObject({
      discount_cents: 1000,
    });
  });

  it("records the customer's use, keyed by hash, when the discount is once per customer", async () => {
    setup();
    const base = discountPayload();

    await createDynamoOrderRepository().create({
      ...base,
      discount: base.discount && { ...base.discount, oncePerCustomer: true },
      discountCustomerHash: "abc123",
    });

    const items = dynamo.commandCalls(TransactWriteCommand)[0]?.args[0].input.TransactItems ?? [];
    expect(items).toHaveLength(10);
    expect(items[6]?.Put?.Item).toMatchObject({ PK: "DISCOUNT#d1", SK: "USE#abc123" });
    expect(items[6]?.Put?.ConditionExpression).toBe("attribute_not_exists(PK)");
    // No plain email is stored with the use item.
    expect(JSON.stringify(items[6]?.Put?.Item)).not.toContain("@");
  });

  it("writes no discount step for an order without a discount", async () => {
    setup();

    await createDynamoOrderRepository().create(validPayload());

    const items = dynamo.commandCalls(TransactWriteCommand)[0]?.args[0].input.TransactItems ?? [];
    expect(touchesDiscount(items)).toBe(false);
  });

  it("retries once without the discount, under the same order number, when a limit was hit", async () => {
    dynamo.on(GetCommand).resolves({});
    dynamo.on(UpdateCommand).resolves({ Attributes: { seq: 1000 } });
    dynamo
      .on(TransactWriteCommand)
      .rejectsOnce(
        new TransactionCanceledException({
          message: "cancelled",
          $metadata: {},
          CancellationReasons: [
            { Code: "None" },
            { Code: "None" },
            { Code: "None" },
            { Code: "None" },
            { Code: "None" },
            { Code: "ConditionalCheckFailed" },
          ],
        }),
      )
      .resolves({});

    const receipt = await createDynamoOrderRepository().create(discountPayload());

    expect(receipt).toMatchObject({
      orderNumber: "PL-001000",
      created: true,
      discountDropped: true,
    });
    // The number counter advanced once only: the retry reuses the number.
    expect(dynamo.commandCalls(UpdateCommand)).toHaveLength(1);

    const writes = dynamo.commandCalls(TransactWriteCommand);
    expect(writes).toHaveLength(2);

    const retry = writes[1]?.args[0].input.TransactItems ?? [];
    expect(touchesDiscount(retry)).toBe(false);
    const order = retry.find((entry) => entry.Put?.Item?.SK === "META")?.Put?.Item;
    expect(order).toMatchObject({ discount_cents: 0, total_cents: 10_000 });
    expect(order?.discount_id).toBeUndefined();
    expect(order?.coupon_code).toBeUndefined();
  });

  it("still returns the winner when the duplicate guard, not the discount, refused it", async () => {
    dynamo
      .on(GetCommand)
      .resolvesOnce({})
      .resolves({ Item: { order_id: "winner-id", order_number: "PL-001001" } });
    dynamo.on(UpdateCommand).resolves({ Attributes: { seq: 1002 } });
    dynamo.on(TransactWriteCommand).rejects(
      new TransactionCanceledException({
        message: "cancelled",
        $metadata: {},
        CancellationReasons: [
          { Code: "ConditionalCheckFailed" },
          { Code: "ConditionalCheckFailed" },
        ],
      }),
    );

    const receipt = await createDynamoOrderRepository().create(discountPayload());

    expect(receipt).toEqual({ orderId: "winner-id", orderNumber: "PL-001001", created: false });
  });

  it("refuses lines that do not add up to the order's discount, before touching the table", async () => {
    const base = discountPayload();
    const bad = {
      ...base,
      discount: base.discount && { ...base.discount, lineDiscounts: { [PRODUCT_ID]: 999 } },
    };

    await expect(createDynamoOrderRepository().create(bad)).rejects.toThrow(
      /order_discount_lines_sum/,
    );
    expect(dynamo.calls()).toHaveLength(0);
  });
});

/**
 * Customers (D49, ADR-045): the customer is created or updated in the order's own transaction,
 * so an inquiry and its customer always land together.
 */
describe("createDynamoOrderRepository.create and the customer", () => {
  const KEY = "k".repeat(64);

  function setup(existingCustomerId?: string): void {
    // The idempotency read first, then the customer lookup.
    dynamo
      .on(GetCommand)
      .resolvesOnce({})
      .resolves(existingCustomerId ? { Item: { customer_id: existingCustomerId } } : {});
    dynamo.on(UpdateCommand).resolves({ Attributes: { seq: 1000 } });
    dynamo.on(TransactWriteCommand).resolves({});
  }

  function written() {
    return dynamo
      .commandCalls(TransactWriteCommand)
      .map((call) => call.args[0].input.TransactItems ?? []);
  }

  it("creates a new customer: a lookup guard put, the counters and the order link", async () => {
    setup();

    await createDynamoOrderRepository().create(validPayload({ customerKey: KEY }));

    const items = written()[0] ?? [];
    const guard = items.find((entry) => entry.Put?.Item?.PK === `CUSTOMERKEY#${KEY}`)?.Put;
    expect(guard?.ConditionExpression).toBe("attribute_not_exists(PK)");
    const customerId = String(guard?.Item?.customer_id);
    expect(customerId).toMatch(/^[0-9a-f-]{36}$/);

    const counters = items.find((entry) => entry.Update?.Key?.PK === `CUSTOMER#${customerId}`);
    expect(counters?.Update?.UpdateExpression).toContain("ADD #ic :one, #iq :cents");
    expect(counters?.Update?.ExpressionAttributeValues).toMatchObject({ ":cents": 10_000 });

    const link = items.find((entry) => String(entry.Put?.Item?.SK).startsWith("ORDER#"))?.Put?.Item;
    expect(link).toMatchObject({
      PK: `CUSTOMER#${customerId}`,
      status: "new",
      total_cents: 10_000,
      hidden: false,
    });
    // The order carries the customer's id.
    const order = items.find((entry) => entry.Put?.Item?.SK === "META")?.Put?.Item;
    expect(order?.customer_id).toBe(customerId);
  });

  it("adds to an existing customer: a check on the guard, no new guard", async () => {
    setup("existing-customer");

    await createDynamoOrderRepository().create(validPayload({ customerKey: KEY }));

    const items = written()[0] ?? [];
    expect(items.some((entry) => entry.Put?.Item?.PK === `CUSTOMERKEY#${KEY}`)).toBe(false);
    expect(items.find((entry) => entry.ConditionCheck)?.ConditionCheck).toMatchObject({
      Key: { PK: `CUSTOMERKEY#${KEY}`, SK: "GUARD" },
      ConditionExpression: "customer_id = :id",
      ExpressionAttributeValues: { ":id": "existing-customer" },
    });
    const update = items.find((entry) => entry.Update)?.Update;
    expect(update?.Key).toEqual({ PK: "CUSTOMER#existing-customer", SK: "META" });
    // Staff's notes and tags are never part of the update.
    expect(JSON.stringify(update)).not.toContain("notes");
  });

  it("looks the customer up again when another inquiry or an erase beat it to the guard", async () => {
    setup();
    dynamo
      .on(TransactWriteCommand)
      .rejectsOnce(
        new TransactionCanceledException({
          message: "cancelled",
          $metadata: {},
          // Order items 0-4, then the customer guard.
          CancellationReasons: [
            { Code: "None" },
            { Code: "None" },
            { Code: "None" },
            { Code: "None" },
            { Code: "None" },
            { Code: "ConditionalCheckFailed" },
            { Code: "None" },
            { Code: "None" },
          ],
        }),
      )
      .resolves({});

    const receipt = await createDynamoOrderRepository().create(validPayload({ customerKey: KEY }));

    expect(receipt).toMatchObject({ orderNumber: "PL-001000", created: true });
    expect(written()).toHaveLength(2);
    // The order number was taken once.
    expect(dynamo.commandCalls(UpdateCommand)).toHaveLength(1);
  });

  it("keeps no email in the lookup guard or the order link", async () => {
    setup();

    await createDynamoOrderRepository().create(validPayload({ customerKey: KEY }));

    const items = written()[0] ?? [];
    const guard = items.find((entry) => entry.Put?.Item?.PK === `CUSTOMERKEY#${KEY}`)?.Put?.Item;
    const link = items.find((entry) => String(entry.Put?.Item?.SK).startsWith("ORDER#"))?.Put?.Item;
    expect(JSON.stringify([guard, link])).not.toContain("@");
  });
});
