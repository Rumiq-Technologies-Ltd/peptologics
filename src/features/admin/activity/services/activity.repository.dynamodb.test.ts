import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/dynamodb/client.server", () => ({
  getDocumentClient: () => ({ send }),
  getTableName: () => "table-test",
}));

import { createDynamoActivityNameRepository } from "./activity.repository.dynamodb";

beforeEach(() => send.mockReset());

describe("createDynamoActivityNameRepository", () => {
  it("reads the lab reports of a page in one batch by key, never a scan", async () => {
    send.mockResolvedValue({
      Responses: {
        "table-test": [
          { PK: "PRODUCT#p1", SK: "COA#r1", lab_id: "bioviridian", report_code: "COA9401" },
          { PK: "PRODUCT#p2", SK: "COA#r2", lab_id: null, report_code: null },
        ],
      },
    });

    const labels = await createDynamoActivityNameRepository().getReportLabels([
      { productId: "p1", reportId: "r1" },
      { productId: "p1", reportId: "r1" },
      { productId: "p2", reportId: "r2" },
      { productId: "p3", reportId: "gone" },
    ]);

    expect(send).toHaveBeenCalledTimes(1);
    const input = send.mock.calls[0]?.[0].input;
    expect(input.RequestItems["table-test"].Keys).toEqual([
      { PK: "PRODUCT#p1", SK: "COA#r1" },
      { PK: "PRODUCT#p2", SK: "COA#r2" },
      { PK: "PRODUCT#p3", SK: "COA#gone" },
    ]);
    expect(labels.get("p1#r1")).toEqual({ labId: "bioviridian", reportCode: "COA9401" });
    expect(labels.get("p2#r2")).toEqual({ labId: null, reportCode: null });
    expect(labels.has("p3#gone")).toBe(false);
  });

  it("makes no call for no reports", async () => {
    expect((await createDynamoActivityNameRepository().getReportLabels([])).size).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
});
