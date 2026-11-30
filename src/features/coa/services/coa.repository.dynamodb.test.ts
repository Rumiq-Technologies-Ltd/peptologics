import { DynamoDBDocumentClient, QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { COA_ENTRIES } from "@/features/coa/constants/coaReports";
import { createCodeCoaRepository } from "@/features/coa/services/coa.repository";
import { createDynamoCoaRepository } from "@/features/coa/services/coa.repository.dynamodb";
import { buildCoaReportItem } from "@/lib/dynamodb/entities";

vi.mock("@/lib/dynamodb/client.server", async () => {
  const { DynamoDBClient: Base } = await import("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient: Doc } = await import("@aws-sdk/lib-dynamodb");
  const client = Doc.from(new Base({ region: "us-east-1" }));
  return { getDocumentClient: () => client, getTableName: () => "test-table" };
});

let dynamo: ReturnType<typeof mockClient>;

beforeEach(() => {
  dynamo = mockClient(DynamoDBDocumentClient);
});

afterEach(() => {
  dynamo.restore();
});

const PRODUCTS = [
  { id: "p1", slug: "mots-c-10mg" },
  { id: "p2", slug: "kpv-10mg" },
  { id: "p3", slug: "no-coa-5mg" },
];

function report(id: string, productId: string, over: Record<string, unknown> = {}) {
  return buildCoaReportItem({
    id,
    product_id: productId,
    lab_id: "axiom",
    report_code: "AX-2026-1759-FVQU",
    lot: "L1",
    purity: "99.51%",
    file: "/coa/a.pdf",
    role: "current",
    created_at: "2026-11-29T00:00:00.000Z",
    ...over,
  });
}

describe("createDynamoCoaRepository", () => {
  it("reads every report with one Query on the sparse COAS partition, never a Scan", async () => {
    dynamo.on(QueryCommand).resolves({ Items: [] });

    await createDynamoCoaRepository().getEntriesBySlug(PRODUCTS);

    expect(dynamo.commandCalls(QueryCommand)).toHaveLength(1);
    expect(dynamo.commandCalls(QueryCommand)[0]?.args[0].input).toMatchObject({
      IndexName: "GSI1",
      ExpressionAttributeValues: { ":pk": "COAS" },
    });
    expect(dynamo.commandCalls(ScanCommand)).toHaveLength(0);
  });

  it("groups reports by product, joins to the catalog by id, and keys by slug", async () => {
    dynamo.on(QueryCommand).resolves({
      Items: [
        report("r1", "p1"),
        report("r2", "p2", {
          lab_id: "bioviridian",
          report_code: "COA9407",
          file: "/coa/kpv-10mg.webp",
        }),
        report("r9", "gone"),
      ],
    });

    const entries = await createDynamoCoaRepository().getEntriesBySlug(PRODUCTS);

    expect(Object.keys(entries).sort()).toEqual(["kpv-10mg", "mots-c-10mg"]);
    expect(entries["mots-c-10mg"]?.current[0]?.verification).toEqual({
      labId: "axiom",
      reportId: "AX-2026-1759-FVQU",
    });
  });

  it("leaves out archived reports and products whose only reports are archived", async () => {
    dynamo.on(QueryCommand).resolves({
      Items: [report("r1", "p1", { role: "archived", deleted_at: "2026-11-29T00:00:00.000Z" })],
    });

    expect(await createDynamoCoaRepository().getEntriesBySlug(PRODUCTS)).toEqual({});
  });

  it("follows pages", async () => {
    dynamo
      .on(QueryCommand)
      .resolvesOnce({ Items: [report("r1", "p1")], LastEvaluatedKey: { PK: "x" } })
      .resolvesOnce({ Items: [report("r2", "p2")] });

    expect(Object.keys(await createDynamoCoaRepository().getEntriesBySlug(PRODUCTS))).toHaveLength(
      2,
    );
  });

  it("throws a DatabaseError when the read fails, so the page can log and degrade", async () => {
    dynamo.on(QueryCommand).rejects(new Error("boom"));

    await expect(createDynamoCoaRepository().getEntriesBySlug(PRODUCTS)).rejects.toMatchObject({
      name: "DatabaseError",
    });
  });
});

describe("createCodeCoaRepository (Supabase mode)", () => {
  it("returns coaReports.ts exactly as it is today, whatever the catalog", async () => {
    expect(await createCodeCoaRepository().getEntriesBySlug(PRODUCTS)).toEqual(COA_ENTRIES);
  });
});
