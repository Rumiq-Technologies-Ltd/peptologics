import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/admin/services/audit.repository.dynamodb", () => ({ putAuditEntry: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));
vi.mock("@/lib/env.client", () => ({ mediaBaseUrl: "https://media.example.test" }));

import {
  CoaWriteConflict,
  type CoaAdminRepository,
  type CoaWriteStep,
} from "@/features/admin/lab-reports/services/coaAdmin.repository";
import {
  createCoaAdminService,
  type CoaAdminService,
} from "@/features/admin/lab-reports/services/coaAdmin.service";
import type { CoaActor } from "@/features/admin/lab-reports/types";
import { buildCoaReportItem, buildProductItems, type Item } from "@/lib/dynamodb/entities";

const ACTOR: CoaActor = { email: "owner@example.com", role: "owner", requestId: "req-1" };
const NOW = new Date("2026-11-29T12:00:00.000Z");

function product(id: string, slug: string, status = "active"): Item[] {
  return buildProductItems(
    {
      id,
      slug,
      name: `Product ${id}`,
      category: "peptide",
      strength_mg: 10,
      strength_unit: "mg",
      price_cents: 5000,
      is_blend: false,
      featured: false,
      sort_order: 10,
      status,
      created_at: "2026-11-01T00:00:00.000Z",
    },
    "2026-11-01T00:00:00.000Z",
  );
}

/** An in-memory table applying the conditions the service relies on. */
class FakeRepository implements CoaAdminRepository {
  items = new Map<string, Item>();
  commits: CoaWriteStep[][] = [];

  private key(item: { PK?: unknown; SK?: unknown }): string {
    return `${item.PK}|${item.SK}`;
  }

  seedProduct(id: string, slug: string, status?: string): void {
    for (const item of product(id, slug, status)) this.items.set(this.key(item), item);
  }

  seedReport(over: Parameters<typeof buildCoaReportItem>[0]): void {
    const item = buildCoaReportItem(over);
    this.items.set(this.key(item), item);
  }

  async listProductItems() {
    return [...this.items.values()].filter((item) => item.entity === "product");
  }
  async getProductItem(productId: string) {
    return this.items.get(`PRODUCT#${productId}|META`) ?? null;
  }
  async listReportItems() {
    return [...this.items.values()].filter((item) => item.GSI1PK === "COAS");
  }
  async listProductReportItems(productId: string) {
    return [...this.items.values()].filter(
      (item) => item.PK === `PRODUCT#${productId}` && String(item.SK).startsWith("COA#"),
    );
  }

  async commit(steps: readonly CoaWriteStep[]): Promise<void> {
    // All conditions first, then all writes: a transaction is all or nothing.
    for (const step of steps) {
      if (step.kind === "update" || step.kind === "delete") continue;
      const target =
        step.kind === "check"
          ? this.items.get(this.key(step.key))
          : this.items.get(this.key(step.item));
      const expression = step.condition?.expression;
      if (!expression) continue;

      const failed =
        (expression === "attribute_not_exists(PK)" && target) ||
        (expression === "attribute_exists(PK)" && !target) ||
        (expression === "#v = :v" && target?.version !== step.condition?.values?.[":v"]);
      if (failed) throw new CoaWriteConflict(step.onConflict ?? "version");
    }
    this.commits.push([...steps]);
    for (const step of steps) {
      if (step.kind === "put" || step.kind === undefined)
        this.items.set(this.key(step.item), step.item);
    }
  }

  audits(): Item[] {
    return this.commits
      .flat()
      .flatMap((step) =>
        step.kind === undefined && step.item.entity === "audit" ? [step.item] : [],
      );
  }
}

const AXIOM = { labId: "axiom", reportCode: "AX-2026-0001-AAAA", lot: "L1", purity: "99.51%" };
const BIO = { labId: "bioviridian", reportCode: "COA0009", lot: "L2", purity: "99.72%" };

let repo: FakeRepository;
let service: CoaAdminService;
let n = 0;

beforeEach(() => {
  repo = new FakeRepository();
  repo.seedProduct("p1", "ipamorelin-10mg");
  repo.seedProduct("p2", "pl3-10mg");
  n = 0;
  service = createCoaAdminService({
    repository: repo,
    now: () => new Date(NOW.getTime() + n++),
    newId: () => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  });
});

describe("addReport", () => {
  it("stores the report exactly as typed, with an audit item in the same transaction", async () => {
    const result = await service.addReport(
      "p1",
      { ...AXIOM, file: "/coa/AX-2026-0001-AAAA.pdf" },
      ACTOR,
    );

    expect(result.success).toBe(true);
    expect(repo.commits).toHaveLength(1);
    const [report, check, audit] = repo.commits[0] ?? [];
    expect(report).toMatchObject({
      item: { entity: "coa_report", role: "current", version: 1, GSI1PK: "COAS" },
    });
    expect(check).toMatchObject({ kind: "check", onConflict: "missing" });
    expect(audit).toMatchObject({
      item: {
        action: "coa_report_added",
        actor_email: "owner@example.com",
        changes: {
          reportCode: { from: null, to: "AX-2026-0001-AAAA" },
          labId: { from: null, to: "axiom" },
        },
      },
    });
  });

  it("refuses a missing product", async () => {
    const result = await service.addReport("nope", AXIOM, ACTOR);
    expect(result).toMatchObject({ success: false, code: "NOT_FOUND" });
  });

  it("refuses a file on a pl3 or pl2 product but allows link-only", async () => {
    const withFile = await service.addReport("p2", { ...AXIOM, file: "/coa/a.pdf" }, ACTOR);
    expect(withFile).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    expect(withFile.success ? [] : withFile.fieldErrors?.file).toHaveLength(1);

    expect((await service.addReport("p2", AXIOM, ACTOR)).success).toBe(true);
  });

  it("refuses the same lab code twice on one product, even if archived", async () => {
    const first = await service.addReport("p1", AXIOM, ACTOR);
    expect(first.success).toBe(true);

    const again = await service.addReport("p1", AXIOM, ACTOR);
    expect(again).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    expect(again.success ? [] : again.fieldErrors?.reportCode).toHaveLength(1);

    if (first.success) await service.archiveReport("p1", first.data.report.id, 1, ACTOR);
    expect((await service.addReport("p1", AXIOM, ACTOR)).success).toBe(false);
  });

  it("allows the same code on a different product", async () => {
    await service.addReport("p1", AXIOM, ACTOR);
    expect((await service.addReport("p2", AXIOM, ACTOR)).success).toBe(true);
  });

  it("adds a report from another company, with no code, only with a file", async () => {
    expect((await service.addReport("p1", { labId: "other" }, ACTOR)).success).toBe(false);

    const added = await service.addReport(
      "p1",
      { labId: "other", file: "/coa/ss-31-10mg.jpg" },
      ACTOR,
    );
    expect(added.success && added.data.report).toMatchObject({ labId: null, reportCode: null });
  });

  it("refuses 'accredited' and a bad purity or code with field errors, writing nothing", async () => {
    const result = await service.addReport(
      "p1",
      { ...AXIOM, lot: "accredited", purity: "100.5%", reportCode: "COA1" },
      ACTOR,
    );

    expect(result).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    expect(Object.keys(result.success ? {} : (result.fieldErrors ?? {})).sort()).toEqual([
      "lot",
      "purity",
      "reportCode",
    ]);
    expect(repo.commits).toHaveLength(0);
  });
});

describe("updateReport", () => {
  async function added(extra: Record<string, unknown> = {}) {
    const result = await service.addReport("p1", { ...AXIOM, ...extra }, ACTOR);
    if (!result.success) throw new Error("setup failed");
    return result.data.report;
  }

  it("changes the lot, purity and file, bumping the version and auditing from → to", async () => {
    const report = await added({ file: "/coa/AX-2026-0001-AAAA.pdf" });

    const result = await service.updateReport(
      "p1",
      report.id,
      1,
      { lot: "L9", purity: "99.9%", file: "/coa/AX-2026-0001-AAAA.pdf" },
      ACTOR,
    );

    expect(result).toMatchObject({ success: true, data: { changedFields: ["lot", "purity"] } });
    expect(repo.audits().at(-1)).toMatchObject({
      action: "coa_report_updated",
      changes: { lot: { from: "L1", to: "L9" }, purity: { from: "99.51%", to: "99.9%" } },
    });
    expect((await service.getDetail("p1"))?.current[0]).toMatchObject({ lot: "L9", version: 2 });
  });

  it("never changes the lab or the code", async () => {
    const report = await added();
    await service.updateReport(
      "p1",
      report.id,
      1,
      { lot: "L9", purity: "99.9%", labId: "bioviridian", reportCode: "COA1" },
      ACTOR,
    );

    expect((await service.getDetail("p1"))?.current[0]).toMatchObject({
      labId: "axiom",
      reportCode: "AX-2026-0001-AAAA",
    });
  });

  it("answers 'Reload' on a stale version and writes nothing", async () => {
    const report = await added();
    const before = repo.commits.length;

    const result = await service.updateReport(
      "p1",
      report.id,
      0,
      { lot: "L9", purity: "99.9%" },
      ACTOR,
    );

    expect(result).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This report changed since you opened it. Reload.",
    });
    expect(repo.commits).toHaveLength(before);
  });

  it("answers 'Reload' when the version moves between the read and the write", async () => {
    const report = await added();
    const original = repo.commit.bind(repo);
    repo.commit = async (steps) => {
      // Somebody else saves first.
      const stored = repo.items.get(`PRODUCT#p1|COA#${report.id}`);
      if (stored) repo.items.set(`PRODUCT#p1|COA#${report.id}`, { ...stored, version: 2 });
      return original(steps);
    };

    const result = await service.updateReport(
      "p1",
      report.id,
      1,
      { lot: "L9", purity: "99.9%" },
      ACTOR,
    );
    expect(result).toMatchObject({ success: false, code: "VERSION_CONFLICT" });
  });

  it("makes no write when nothing changed", async () => {
    const report = await added();
    const before = repo.commits.length;

    const result = await service.updateReport(
      "p1",
      report.id,
      1,
      { lot: "L1", purity: "99.51%" },
      ACTOR,
    );

    expect(result).toMatchObject({ success: true, data: { changedFields: [] } });
    expect(repo.commits).toHaveLength(before);
  });

  it("refuses a file on a pl3 product and refuses clearing a verified report's lot", async () => {
    const link = await service.addReport("p2", AXIOM, ACTOR);
    if (!link.success) throw new Error("setup");
    expect(
      await service.updateReport(
        "p2",
        link.data.report.id,
        1,
        { lot: "L1", purity: "99.51%", file: "/coa/a.pdf" },
        ACTOR,
      ),
    ).toMatchObject({ success: false, code: "VALIDATION_FAILED" });

    const report = await added({ reportCode: "AX-2026-1759-AAAA" });
    expect(
      await service.updateReport("p1", report.id, 1, { lot: "", purity: "99.51%" }, ACTOR),
    ).toMatchObject({
      success: false,
    });
  });

  it("refuses editing an archived report", async () => {
    const report = await added();
    await service.archiveReport("p1", report.id, 1, ACTOR);
    expect(
      await service.updateReport("p1", report.id, 2, { lot: "L9", purity: "99.9%" }, ACTOR),
    ).toMatchObject({
      success: false,
    });
  });
});

describe("archive and restore", () => {
  it("archives (soft delete) and restores, each audited, and never deletes", async () => {
    const added = await service.addReport("p1", AXIOM, ACTOR);
    if (!added.success) throw new Error("setup");
    const id = added.data.report.id;

    expect(await service.archiveReport("p1", id, 1, ACTOR)).toMatchObject({
      success: true,
      data: { report: { role: "archived", version: 2 } },
    });
    expect((await service.getDetail("p1"))?.archived).toHaveLength(1);
    expect(repo.items.has(`PRODUCT#p1|COA#${id}`)).toBe(true);

    expect(await service.restoreReport("p1", id, 2, ACTOR)).toMatchObject({
      success: true,
      data: { report: { role: "current", deletedAt: null, version: 3 } },
    });
    expect(repo.audits().map((a) => a.action)).toEqual([
      "coa_report_added",
      "coa_report_archived",
      "coa_report_restored",
    ]);
  });

  it("refuses archiving twice and restoring a current report", async () => {
    const added = await service.addReport("p1", AXIOM, ACTOR);
    if (!added.success) throw new Error("setup");
    const id = added.data.report.id;

    expect(await service.restoreReport("p1", id, 1, ACTOR)).toMatchObject({ success: false });
    await service.archiveReport("p1", id, 1, ACTOR);
    expect(await service.archiveReport("p1", id, 2, ACTOR)).toMatchObject({ success: false });
  });

  it("answers 'Reload' on a stale version", async () => {
    const added = await service.addReport("p1", AXIOM, ACTOR);
    if (!added.success) throw new Error("setup");
    expect(await service.archiveReport("p1", added.data.report.id, 7, ACTOR)).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });
  });
});

describe("setPrevious (today's getPreviousReport rule)", () => {
  /** IPA 10 mg today: a current Axiom PDF, and an archived Bioviridian scan. */
  async function ipa() {
    const current = await service.addReport(
      "p1",
      { ...AXIOM, file: "/coa/AX-2026-0002-BBBB.pdf" },
      ACTOR,
    );
    const old = await service.addReport("p1", { ...BIO, file: "/coa/ipamorelin-10mg.webp" }, ACTOR);
    if (!current.success || !old.success) throw new Error("setup");
    await service.archiveReport("p1", old.data.report.id, 1, ACTOR);
    return { currentId: current.data.report.id, oldId: old.data.report.id };
  }

  it("lists which archived reports are eligible", async () => {
    const { oldId } = await ipa();
    expect((await service.getDetail("p1"))?.eligiblePreviousIds).toEqual([oldId]);
  });

  it("sets an archived report as previous with a custom label", async () => {
    const { oldId } = await ipa();

    const result = await service.setPrevious(
      "p1",
      oldId,
      2,
      "Previous certificate · 10 mg lot",
      ACTOR,
    );

    expect(result).toMatchObject({
      success: true,
      data: { report: { role: "previous", previousLabel: "Previous certificate · 10 mg lot" } },
    });
    const detail = await service.getDetail("p1");
    expect(detail?.previous?.id).toBe(oldId);
    expect(detail?.previousShows).toBe(true);
    expect(repo.audits().at(-1)).toMatchObject({ action: "coa_previous_set" });
  });

  it("swaps: the report it replaces goes back to the archive, in one transaction", async () => {
    const { oldId } = await ipa();
    await service.setPrevious("p1", oldId, 2, undefined, ACTOR);
    const other = await service.addReport(
      "p1",
      { ...BIO, reportCode: "COA0003", file: "/coa/tesamorelin-10mg.webp" },
      ACTOR,
    );
    if (!other.success) throw new Error("setup");
    await service.archiveReport("p1", other.data.report.id, 1, ACTOR);

    const before = repo.commits.length;
    const result = await service.setPrevious("p1", other.data.report.id, 2, undefined, ACTOR);

    expect(result.success).toBe(true);
    expect(repo.commits).toHaveLength(before + 1);
    const detail = await service.getDetail("p1");
    expect(detail?.previous?.id).toBe(other.data.report.id);
    expect(detail?.archived.map((r) => r.id)).toContain(oldId);
  });

  it("refuses when a current report is link-only, or only one lab is involved", async () => {
    // Link-only current report: the previous would never show.
    await service.addReport("p1", AXIOM, ACTOR);
    const old = await service.addReport("p1", { ...BIO, file: "/coa/ipamorelin-10mg.webp" }, ACTOR);
    if (!old.success) throw new Error("setup");
    await service.archiveReport("p1", old.data.report.id, 1, ACTOR);
    expect(await service.setPrevious("p1", old.data.report.id, 2, undefined, ACTOR)).toMatchObject({
      success: false,
      code: "VALIDATION_FAILED",
    });

    // Both reports from one lab.
    repo.seedProduct("p3", "cjc-ipa-10mg");
    await service.addReport("p3", { ...AXIOM, file: "/coa/AX-2026-0004-DDDD.pdf" }, ACTOR);
    const same = await service.addReport(
      "p3",
      { ...AXIOM, reportCode: "AX-2026-0002-BBBB", file: "/coa/AX-2026-0002-BBBB.pdf" },
      ACTOR,
    );
    if (!same.success) throw new Error("setup");
    await service.archiveReport("p3", same.data.report.id, 1, ACTOR);
    expect((await service.getDetail("p3"))?.eligiblePreviousIds).toEqual([]);
  });

  it("only takes an archived report, refuses 'accredited' in the label, and checks the version", async () => {
    const { currentId, oldId } = await ipa();
    expect(await service.setPrevious("p1", currentId, 1, undefined, ACTOR)).toMatchObject({
      success: false,
    });
    expect(await service.setPrevious("p1", oldId, 2, "Accredited", ACTOR)).toMatchObject({
      success: false,
    });
    expect(await service.setPrevious("p1", oldId, 9, undefined, ACTOR)).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });
  });
});

describe("lists", () => {
  it("flags products with no COA and counts only active ones for the home card", async () => {
    repo.seedProduct("p4", "old-10mg", "archived");
    await service.addReport("p1", AXIOM, ACTOR);

    const summaries = await service.listProducts();
    expect(summaries.find((s) => s.product.id === "p1")).toMatchObject({
      currentCount: 1,
      labs: ["axiom"],
      hasNoCoa: false,
    });
    expect(summaries.find((s) => s.product.id === "p2")?.hasNoCoa).toBe(true);
    expect(await service.countProductsWithoutCoa()).toBe(1); // p2; p4 is archived
  });

  it("returns null detail for an unknown product and flags link-only slugs", async () => {
    expect(await service.getDetail("nope")).toBeNull();
    expect((await service.getDetail("p2"))?.linkOnly).toBe(true);
    expect((await service.getDetail("p1"))?.linkOnly).toBe(false);
  });

  it("treats an elora product as link-only: no file, link-only report allowed (D46)", async () => {
    repo.seedProduct("p5", "elora-5mg");

    const withFile = await service.addReport("p5", { ...AXIOM, file: "/coa/a.pdf" }, ACTOR);
    expect(withFile).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    expect(withFile.success ? [] : withFile.fieldErrors?.file).toHaveLength(1);

    expect((await service.addReport("p5", AXIOM, ACTOR)).success).toBe(true);
    expect((await service.getDetail("p5"))?.linkOnly).toBe(true);
  });

  it("keeps archived products' reports", async () => {
    repo.seedProduct("p4", "old-10mg", "archived");
    expect((await service.addReport("p4", AXIOM, ACTOR)).success).toBe(true);
  });
});
