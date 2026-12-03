import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/dynamodb/client.server", () => ({
  getDocumentClient: () => ({ send }),
  getTableName: () => "table-test",
}));

import { createDynamoActivityNameRepository } from "./activity.repository.dynamodb";

interface SentInput {
  TableName: string;
  Key: { PK: string; SK: string };
  ProjectionExpression: string;
}

const ITEMS: Record<string, Record<string, unknown>> = {
  "PRODUCT#p1|COA#r1": { lab_id: "bioviridian", report_code: "COA9401" },
  "PRODUCT#p2|COA#r2": { lab_id: null, report_code: null },
};

function sentInputs(): SentInput[] {
  return send.mock.calls.map((call) => (call[0] as { input: SentInput }).input);
}

beforeEach(() => {
  send.mockReset();
  send.mockImplementation(async (command: { input: SentInput }) => ({
    Item: ITEMS[`${command.input.Key.PK}|${command.input.Key.SK}`],
  }));
});

describe("createDynamoActivityNameRepository", () => {
  it("reads each distinct report with its own GetItem by key, never a batch or a scan", async () => {
    const labels = await createDynamoActivityNameRepository().getReportLabels([
      { productId: "p1", reportId: "r1" },
      { productId: "p1", reportId: "r1" },
      { productId: "p2", reportId: "r2" },
      { productId: "p3", reportId: "gone" },
    ]);

    expect(send).toHaveBeenCalledTimes(3);
    expect(sentInputs().map((input) => input.Key)).toEqual([
      { PK: "PRODUCT#p1", SK: "COA#r1" },
      { PK: "PRODUCT#p2", SK: "COA#r2" },
      { PK: "PRODUCT#p3", SK: "COA#gone" },
    ]);
    for (const input of sentInputs()) {
      expect(input.TableName).toBe("table-test");
      expect(input.ProjectionExpression).toBe("PK, SK, lab_id, report_code");
    }
    expect(send.mock.calls.every((call) => call[0].constructor.name === "GetCommand")).toBe(true);

    expect(labels.get("p1#r1")).toEqual({ labId: "bioviridian", reportCode: "COA9401" });
    expect(labels.get("p2#r2")).toEqual({ labId: null, reportCode: null });
    expect(labels.has("p3#gone")).toBe(false);
  });

  it("looks up at most 25 reports", async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ productId: "p", reportId: `r${i}` }));

    await createDynamoActivityNameRepository().getReportLabels(many);

    expect(send).toHaveBeenCalledTimes(25);
  });

  it("makes no call for no reports", async () => {
    expect((await createDynamoActivityNameRepository().getReportLabels([])).size).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it("fails as a whole when a read is refused, so the service falls back to neutral phrases", async () => {
    send.mockReset();
    send.mockRejectedValue(new Error("AccessDeniedException"));

    await expect(
      createDynamoActivityNameRepository().getReportLabels([{ productId: "p1", reportId: "r1" }]),
    ).rejects.toThrow();
  });
});
