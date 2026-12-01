import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { commitAdminSteps, queryAllItems } from "@/features/admin/services/adminCommit";
import { MAX_TRANSACTION_ITEMS } from "@/features/admin/services/adminCommit.types";
import { DatabaseError } from "@/lib/errors";

vi.mock("@/lib/dynamodb/client.server", async () => {
  const { DynamoDBClient: Base } = await import("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient: Doc } = await import("@aws-sdk/lib-dynamodb");
  const client = Doc.from(new Base({ region: "us-east-1" }));
  return { getDocumentClient: () => client, getTableName: () => "test-table" };
});

type Kind = "version" | "exists";

class TestConflict extends Error {
  constructor(readonly kind: Kind) {
    super(kind);
  }
}

const options = {
  operation: "test.commit",
  defaultConflict: "version" as Kind,
  toConflict: (kind: Kind) => new TestConflict(kind),
};

let dynamo: ReturnType<typeof mockClient>;

beforeEach(() => {
  dynamo = mockClient(DynamoDBDocumentClient);
});

afterEach(() => {
  dynamo.restore();
});

function cancelled(codes: string[]): TransactionCanceledException {
  return new TransactionCanceledException({
    message: "cancelled",
    $metadata: {},
    CancellationReasons: codes.map((Code) => ({ Code })),
  });
}

describe("commitAdminSteps", () => {
  it("sends puts, updates and checks as one transaction with their conditions", async () => {
    dynamo.on(TransactWriteCommand).resolves({});

    await commitAdminSteps<Kind>(
      [
        { item: { PK: "a", SK: "b" }, condition: { expression: "attribute_not_exists(PK)" } },
        {
          kind: "update",
          key: { PK: "a", SK: "b" },
          update: "SET #v = :n",
          names: { "#v": "version" },
          values: { ":n": 2 },
          condition: { expression: "#v = :o", values: { ":o": 1 } },
        },
        {
          kind: "check",
          key: { PK: "c", SK: "d" },
          condition: { expression: "attribute_exists(PK)" },
        },
      ],
      options,
    );

    const items = dynamo.commandCalls(TransactWriteCommand)[0]?.args[0].input.TransactItems;
    expect(items).toHaveLength(3);
    expect(items?.[0]?.Put).toMatchObject({
      TableName: "test-table",
      ConditionExpression: "attribute_not_exists(PK)",
    });
    expect(items?.[1]?.Update).toMatchObject({
      UpdateExpression: "SET #v = :n",
      ExpressionAttributeNames: { "#v": "version" },
      ExpressionAttributeValues: { ":n": 2, ":o": 1 },
    });
    expect(items?.[2]?.ConditionCheck).toMatchObject({ Key: { PK: "c", SK: "d" } });
  });

  it("maps the failed condition to that step's conflict kind, else the default", async () => {
    dynamo.on(TransactWriteCommand).rejects(cancelled(["None", "ConditionalCheckFailed"]));

    await expect(
      commitAdminSteps<Kind>(
        [{ item: { PK: "a", SK: "1" } }, { item: { PK: "a", SK: "2" }, onConflict: "exists" }],
        options,
      ),
    ).rejects.toMatchObject({ kind: "exists" });

    await expect(
      commitAdminSteps<Kind>(
        [{ item: { PK: "a", SK: "1" } }, { item: { PK: "a", SK: "2" } }],
        options,
      ),
    ).rejects.toMatchObject({ kind: "version" });
  });

  it("wraps any other failure as a DatabaseError", async () => {
    dynamo.on(TransactWriteCommand).rejects(new Error("boom"));

    await expect(
      commitAdminSteps<Kind>([{ item: { PK: "a", SK: "1" } }], options),
    ).rejects.toBeInstanceOf(DatabaseError);
  });

  it("refuses more than the transaction limit without calling DynamoDB", async () => {
    const steps = Array.from({ length: MAX_TRANSACTION_ITEMS + 1 }, (_, index) => ({
      item: { PK: "a", SK: String(index) },
    }));

    await expect(commitAdminSteps<Kind>(steps, options)).rejects.toBeInstanceOf(DatabaseError);
    expect(dynamo.commandCalls(TransactWriteCommand)).toHaveLength(0);
  });
});

describe("queryAllItems", () => {
  it("follows pages until the Query is exhausted", async () => {
    dynamo
      .on(QueryCommand)
      .resolvesOnce({ Items: [{ id: "a" }], LastEvaluatedKey: { PK: "x" } })
      .resolvesOnce({ Items: [{ id: "b" }] });

    const items = await queryAllItems({ TableName: "test-table" });

    expect(items.map((item) => item.id)).toEqual(["a", "b"]);
  });
});
