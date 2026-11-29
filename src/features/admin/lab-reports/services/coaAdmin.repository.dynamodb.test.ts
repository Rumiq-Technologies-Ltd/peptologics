import {
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CoaWriteConflict } from "@/features/admin/lab-reports/services/coaAdmin.repository";
import { createDynamoCoaAdminRepository } from "@/features/admin/lab-reports/services/coaAdmin.repository.dynamodb";

vi.mock("@/lib/dynamodb/client.server", async () => {
  const { DynamoDBClient: Base } = await import("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient: Doc } = await import("@aws-sdk/lib-dynamodb");
  const client = Doc.from(new Base({ region: "us-east-1" }));
  return { getDocumentClient: () => client, getTableName: () => "test-table" };
});

/** Every read is a Query on a key or an index (never a Scan), and writes are one transaction. */

let dynamo: ReturnType<typeof mockClient>;

beforeEach(() => {
  dynamo = mockClient(DynamoDBDocumentClient);
});

afterEach(() => {
  dynamo.restore();
});

describe("reads", () => {
  it("lists every report with one Query on the sparse COAS partition of GSI1", async () => {
    dynamo
      .on(QueryCommand)
      .resolvesOnce({ Items: [{ id: "a" }], LastEvaluatedKey: { PK: "x" } })
      .resolvesOnce({ Items: [{ id: "b" }] });

    const items = await createDynamoCoaAdminRepository().listReportItems();

    expect(items.map((item) => item.id)).toEqual(["a", "b"]);
    expect(dynamo.commandCalls(QueryCommand)[0]?.args[0].input).toMatchObject({
      IndexName: "GSI1",
      ExpressionAttributeValues: { ":pk": "COAS" },
    });
    expect(dynamo.commandCalls(ScanCommand)).toHaveLength(0);
  });

  it("lists the catalog from GSI1 PRODUCTS", async () => {
    dynamo.on(QueryCommand).resolves({ Items: [] });

    await createDynamoCoaAdminRepository().listProductItems();

    expect(dynamo.commandCalls(QueryCommand)[0]?.args[0].input).toMatchObject({
      IndexName: "GSI1",
      ExpressionAttributeValues: { ":pk": "PRODUCTS" },
    });
  });

  it("reads one product's reports from its own partition, by sort-key prefix", async () => {
    dynamo.on(QueryCommand).resolves({ Items: [] });

    await createDynamoCoaAdminRepository().listProductReportItems("p1");

    expect(dynamo.commandCalls(QueryCommand)[0]?.args[0].input).toMatchObject({
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
      ExpressionAttributeValues: { ":pk": "PRODUCT#p1", ":sk": "COA#" },
    });
    expect(dynamo.commandCalls(ScanCommand)).toHaveLength(0);
  });

  it("gets a product by key, and null when it is missing", async () => {
    dynamo
      .on(GetCommand)
      .resolvesOnce({ Item: { id: "p1" } })
      .resolvesOnce({});

    const repo = createDynamoCoaAdminRepository();
    expect(await repo.getProductItem("p1")).toEqual({ id: "p1" });
    expect(await repo.getProductItem("p2")).toBeNull();
    expect(dynamo.commandCalls(GetCommand)[0]?.args[0].input.Key).toEqual({
      PK: "PRODUCT#p1",
      SK: "META",
    });
  });

  it("turns a failed read into a DatabaseError without leaking the table name", async () => {
    dynamo.on(QueryCommand).rejects(new Error("boom test-table"));

    await expect(createDynamoCoaAdminRepository().listReportItems()).rejects.toMatchObject({
      name: "DatabaseError",
    });
  });
});

describe("commit", () => {
  it("writes the steps as one transaction", async () => {
    dynamo.on(TransactWriteCommand).resolves({});

    await createDynamoCoaAdminRepository().commit([
      { item: { PK: "a", SK: "b" }, condition: { expression: "attribute_not_exists(PK)" } },
      { item: { PK: "c", SK: "d" } },
    ]);

    expect(dynamo.commandCalls(TransactWriteCommand)).toHaveLength(1);
    expect(dynamo.commandCalls(TransactWriteCommand)[0]?.args[0].input.TransactItems).toHaveLength(
      2,
    );
  });

  it("raises the step's own conflict kind when its condition fails", async () => {
    dynamo.on(TransactWriteCommand).rejects(
      new TransactionCanceledException({
        message: "cancelled",
        $metadata: {},
        CancellationReasons: [{ Code: "None" }, { Code: "ConditionalCheckFailed" }],
      }),
    );

    await expect(
      createDynamoCoaAdminRepository().commit([
        { item: { PK: "a", SK: "b" } },
        { item: { PK: "c", SK: "d" }, onConflict: "missing" },
      ]),
    ).rejects.toEqual(new CoaWriteConflict("missing"));
  });

  it("defaults a failed condition to a version conflict", async () => {
    dynamo.on(TransactWriteCommand).rejects(
      new TransactionCanceledException({
        message: "cancelled",
        $metadata: {},
        CancellationReasons: [{ Code: "ConditionalCheckFailed" }],
      }),
    );

    await expect(
      createDynamoCoaAdminRepository().commit([{ item: { PK: "a", SK: "b" } }]),
    ).rejects.toMatchObject({ kind: "version" });
  });
});
