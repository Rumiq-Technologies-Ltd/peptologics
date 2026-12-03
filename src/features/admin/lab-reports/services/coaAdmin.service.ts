import { randomUUID } from "node:crypto";

import {
  coaReportInputSchema,
  previousLabelSchema,
  toFieldErrors,
} from "@/features/admin/lab-reports/validation/coaReport.schema";
import { isLinkOnlySlug, OTHER_LAB } from "@/features/admin/lab-reports/utils/coaRules";
import type {
  AdminCoaReport,
  CoaActor,
  CoaChangeOutcome,
  CoaProductDetail,
  CoaProductRef,
  CoaProductSummary,
  CoaReportMatch,
} from "@/features/admin/lab-reports/types";
import { COA_LABS } from "@/features/coa/constants/labs";
import { buildChangeAuditItem } from "@/features/admin/services/auditItem";
import { getPreviousReport } from "@/features/coa/constants/coaEntry";
import { buildCoaEntry } from "@/features/coa/services/coaEntry.mapper";
import {
  buildCoaReportItem,
  type AuditAction,
  type CoaReportSource,
  type Item,
} from "@/lib/dynamodb/entities";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/types/result";

import { byCreated, toAdminCoaReport } from "./coaAdmin.mapper";
import {
  CoaWriteConflict,
  type CoaAdminRepository,
  type CoaWriteStep,
} from "./coaAdmin.repository";

/**
 * Admin lab-report rules (D42): add, edit, archive, restore, choose the previous certificate.
 *
 * Every change is one transaction: the report (and, for a swap, the report it replaces) plus its
 * audit item, so a change cannot exist without its log line. Nothing is deleted: archive is a role.
 * The service knows nothing about Next.js; the server actions revalidate pages afterwards.
 */

export interface CoaAdminDeps {
  repository: CoaAdminRepository;
  now?: () => Date;
  newId?: () => string;
}

export interface CoaAdminService {
  listProducts(): Promise<CoaProductSummary[]>;
  /**
   * Read-only, for the admin search: the reports (not archived) whose product, lab, code or lot
   * contains `term`. The same two reads as `listProducts`; nothing is written.
   */
  searchReports(term: string): Promise<CoaReportMatch[]>;
  /** Active products with no current report: the home card's number. */
  countProductsWithoutCoa(): Promise<number>;
  getDetail(productId: string): Promise<CoaProductDetail | null>;
  addReport(
    productId: string,
    input: unknown,
    actor: CoaActor,
  ): Promise<ServiceResult<CoaChangeOutcome>>;
  updateReport(
    productId: string,
    reportId: string,
    expectedVersion: number,
    input: unknown,
    actor: CoaActor,
  ): Promise<ServiceResult<CoaChangeOutcome>>;
  archiveReport(
    productId: string,
    reportId: string,
    expectedVersion: number,
    actor: CoaActor,
  ): Promise<ServiceResult<CoaChangeOutcome>>;
  restoreReport(
    productId: string,
    reportId: string,
    expectedVersion: number,
    actor: CoaActor,
  ): Promise<ServiceResult<CoaChangeOutcome>>;
  setPrevious(
    productId: string,
    reportId: string,
    expectedVersion: number,
    label: unknown,
    actor: CoaActor,
  ): Promise<ServiceResult<CoaChangeOutcome>>;
}

const LINK_ONLY_MESSAGE =
  "PL3, PL2 and Elora reports are link-only: the lab's own record is the report, so no file can be added.";
const CONFLICT_MESSAGE = "This report changed since you opened it. Reload.";
const VALIDATION_MESSAGE = "Check the highlighted fields and try again.";
const NO_PRODUCT_MESSAGE = "That product no longer exists.";
const NO_REPORT_MESSAGE = "That report no longer exists.";

type Changes = Record<string, { from: unknown; to: unknown }>;

function toProductRef(item: Item): CoaProductRef {
  return {
    id: String(item.id),
    name: String(item.name),
    slug: String(item.slug),
    status: String(item.status),
    strength: Number(item.strength_mg),
    strengthUnit: String(item.strength_unit),
  };
}

function toSource(report: AdminCoaReport, overrides: Partial<CoaReportSource>): CoaReportSource {
  return {
    id: report.id,
    product_id: report.productId,
    lab_id: report.labId,
    report_code: report.reportCode,
    lot: report.lot,
    purity: report.purity,
    file: report.file,
    role: report.role,
    previous_label: report.previousLabel,
    version: report.version,
    deleted_at: report.deletedAt,
    created_at: report.createdAt,
    updated_at: report.updatedAt,
    ...overrides,
  };
}

function versionCondition(expected: number): NonNullable<CoaWriteStep["condition"]> {
  return { expression: "#v = :v", names: { "#v": "version" }, values: { ":v": expected } };
}

/** Each of these fields that differs between two reports, as before and after. */
function diffReports(before: AdminCoaReport, after: AdminCoaReport): Changes {
  const changes: Changes = {};
  const fields = ["lot", "purity", "file", "previousLabel", "role"] as const;

  for (const field of fields) {
    if (before[field] !== after[field]) {
      changes[field] = { from: before[field], to: after[field] };
    }
  }

  return changes;
}

export function createCoaAdminService({
  repository,
  now = () => new Date(),
  newId = randomUUID,
}: CoaAdminDeps): CoaAdminService {
  async function commit(steps: CoaWriteStep[]): Promise<ServiceResult<null>> {
    try {
      await repository.commit(steps);
      return ok(null);
    } catch (error) {
      if (error instanceof CoaWriteConflict) {
        if (error.kind === "missing") return fail("NOT_FOUND", NO_PRODUCT_MESSAGE);
        if (error.kind === "version") return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
      }
      logger.error("admin_coa_write_failed", { error });
      return fail("PERSISTENCE_FAILED", "Unable to save the lab report. Please try again.");
    }
  }

  async function loadReports(productId: string): Promise<AdminCoaReport[]> {
    return (await repository.listProductReportItems(productId))
      .map(toAdminCoaReport)
      .sort(byCreated);
  }

  /** Whether making `candidate` the previous report would show it on /lab-testing today. */
  function wouldShowAsPrevious(reports: AdminCoaReport[], candidate: AdminCoaReport): boolean {
    const others = reports.filter(
      (report) => report.role !== "previous" && report.id !== candidate.id,
    );
    const entry = buildCoaEntry([...others, { ...candidate, role: "previous" }]);
    return entry !== null && getPreviousReport(entry) !== null;
  }

  function fileProblem(slug: string, file: string | undefined): ServiceResult<never> | null {
    if (file && isLinkOnlySlug(slug)) {
      return fail("VALIDATION_FAILED", VALIDATION_MESSAGE, {
        fieldErrors: { file: [LINK_ONLY_MESSAGE] },
      });
    }
    return null;
  }

  function validate<T>(
    result:
      { success: true; data: T } | { success: false; error: Parameters<typeof toFieldErrors>[0] },
  ): ServiceResult<T> {
    return result.success
      ? ok(result.data)
      : fail("VALIDATION_FAILED", VALIDATION_MESSAGE, { fieldErrors: toFieldErrors(result.error) });
  }

  function auditStep(
    actor: CoaActor,
    action: AuditAction,
    report: AdminCoaReport,
    changes: Changes,
    at: Date,
  ): CoaWriteStep {
    return {
      item: buildChangeAuditItem(actor, action, `${report.productId}#${report.id}`, changes, at),
    };
  }

  const service: CoaAdminService = {
    async listProducts(): Promise<CoaProductSummary[]> {
      const [productItems, reportItems] = await Promise.all([
        repository.listProductItems(),
        repository.listReportItems(),
      ]);

      const byProduct = new Map<string, AdminCoaReport[]>();
      for (const report of reportItems.map(toAdminCoaReport)) {
        byProduct.set(report.productId, [...(byProduct.get(report.productId) ?? []), report]);
      }

      return productItems
        .map((item): CoaProductSummary => {
          const product = toProductRef(item);
          const current = (byProduct.get(product.id) ?? []).filter((r) => r.role === "current");
          const labs = [...new Set(current.flatMap((r) => (r.labId ? [r.labId] : [])))];

          return {
            product,
            currentCount: current.length,
            labs,
            hasOtherCompanyReport: current.some((report) => report.labId === null),
            hasNoCoa: current.length === 0,
          };
        })
        .sort((a, b) => a.product.name.localeCompare(b.product.name, "en"));
    },

    async searchReports(term): Promise<CoaReportMatch[]> {
      const needle = term.trim().toLowerCase();
      if (!needle) return [];
      const [productItems, reportItems] = await Promise.all([
        repository.listProductItems(),
        repository.listReportItems(),
      ]);
      const products = new Map(
        productItems.map((item) => [toProductRef(item).id, toProductRef(item)]),
      );

      return reportItems
        .map(toAdminCoaReport)
        .filter((report) => report.role !== "archived")
        .flatMap((report): CoaReportMatch[] => {
          const product = products.get(report.productId);
          if (!product) return [];
          const lab = report.labId ? COA_LABS[report.labId].shortName : "";
          const haystack = [
            product.name,
            product.slug,
            lab,
            report.reportCode ?? "",
            report.lot ?? "",
          ];
          if (!haystack.some((field) => field.toLowerCase().includes(needle))) return [];
          return [{ report, product, labName: lab || null }];
        });
    },

    async countProductsWithoutCoa(): Promise<number> {
      const summaries = await service.listProducts();
      return summaries.filter((s) => s.hasNoCoa && s.product.status !== "archived").length;
    },

    async getDetail(productId): Promise<CoaProductDetail | null> {
      const productItem = await repository.getProductItem(productId);
      if (!productItem) return null;

      const product = toProductRef(productItem);
      const reports = await loadReports(productId);
      const archived = reports.filter((report) => report.role === "archived");
      const entry = buildCoaEntry(reports);

      return {
        product,
        current: reports.filter((report) => report.role === "current"),
        previous: reports.find((report) => report.role === "previous") ?? null,
        archived,
        previousShows: entry !== null && getPreviousReport(entry) !== null,
        eligiblePreviousIds: archived
          .filter((report) => wouldShowAsPrevious(reports, report))
          .map((report) => report.id),
        linkOnly: isLinkOnlySlug(product.slug),
      };
    },

    async addReport(productId, rawInput, actor): Promise<ServiceResult<CoaChangeOutcome>> {
      const validated = validate(coaReportInputSchema.safeParse(rawInput));
      if (!validated.success) return validated;
      const input = validated.data;

      const productItem = await repository.getProductItem(productId);
      if (!productItem) return fail("NOT_FOUND", NO_PRODUCT_MESSAGE);

      const badFile = fileProblem(String(productItem.slug), input.file);
      if (badFile) return badFile;

      const labId = input.labId === OTHER_LAB ? null : input.labId;
      const code = labId ? (input.reportCode ?? null) : null;

      // One report per product per lab code, archived ones included: restore it instead.
      const existing = await loadReports(productId);
      if (code && existing.some((report) => report.labId === labId && report.reportCode === code)) {
        return fail("VALIDATION_FAILED", VALIDATION_MESSAGE, {
          fieldErrors: {
            reportCode: ["This product already has that report. If it is archived, restore it."],
          },
        });
      }

      const at = now();
      const stamp = at.toISOString();
      const id = newId();
      const source: CoaReportSource = {
        id,
        product_id: productId,
        lab_id: labId,
        report_code: code,
        lot: input.lot ?? null,
        purity: input.purity ?? null,
        file: input.file ?? null,
        role: "current",
        version: 1,
        created_at: stamp,
        updated_at: stamp,
      };
      const item = buildCoaReportItem(source);
      const report = toAdminCoaReport(item);

      const written = await commit([
        { item, condition: { expression: "attribute_not_exists(PK)" }, onConflict: "exists" },
        {
          kind: "check",
          key: { PK: `PRODUCT#${productId}`, SK: "META" },
          condition: { expression: "attribute_exists(PK)" },
          onConflict: "missing",
        },
        auditStep(
          actor,
          "coa_report_added",
          report,
          {
            labId: { from: null, to: report.labId },
            reportCode: { from: null, to: report.reportCode },
            lot: { from: null, to: report.lot },
            purity: { from: null, to: report.purity },
            file: { from: null, to: report.file },
          },
          at,
        ),
      ]);
      if (!written.success) return written;

      return ok({ report, changedFields: ["created"] });
    },

    async updateReport(
      productId,
      reportId,
      expectedVersion,
      rawInput,
      actor,
    ): Promise<ServiceResult<CoaChangeOutcome>> {
      const reports = await loadReports(productId);
      const before = reports.find((report) => report.id === reportId);
      if (!before) return fail("NOT_FOUND", NO_REPORT_MESSAGE);
      if (before.version !== expectedVersion) return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
      if (before.role === "archived") {
        return fail("VALIDATION_FAILED", "Restore this report before editing it.");
      }

      const raw = (rawInput ?? {}) as Record<string, unknown>;
      // The lab and the code never change: only the lot, purity, file (and the previous label).
      const validated = validate(
        coaReportInputSchema.safeParse({
          labId: before.labId ?? OTHER_LAB,
          reportCode: before.reportCode ?? undefined,
          lot: raw.lot,
          purity: raw.purity,
          file: raw.file,
        }),
      );
      if (!validated.success) return validated;

      const label = validate(previousLabelSchema.safeParse(raw.previousLabel));
      if (!label.success) {
        return fail("VALIDATION_FAILED", VALIDATION_MESSAGE, {
          fieldErrors: { previousLabel: label.fieldErrors?.form ?? [] },
        });
      }

      const productItem = await repository.getProductItem(productId);
      if (!productItem) return fail("NOT_FOUND", NO_PRODUCT_MESSAGE);

      const badFile = fileProblem(String(productItem.slug), validated.data.file);
      if (badFile) return badFile;

      const at = now();
      const stamp = at.toISOString();
      const after: AdminCoaReport = {
        ...before,
        lot: validated.data.lot ?? null,
        purity: validated.data.purity ?? null,
        file: validated.data.file ?? null,
        previousLabel: before.role === "previous" ? (label.data ?? null) : null,
        version: before.version + 1,
        updatedAt: stamp,
      };

      const changes = diffReports(before, after);
      const changedFields = Object.keys(changes);
      if (changedFields.length === 0) return ok({ report: before, changedFields: [] });

      const written = await commit([
        {
          item: buildCoaReportItem(toSource(after, {})),
          condition: versionCondition(before.version),
          onConflict: "version",
        },
        auditStep(actor, "coa_report_updated", after, changes, at),
      ]);
      if (!written.success) return written;

      return ok({ report: after, changedFields });
    },

    async archiveReport(productId, reportId, expectedVersion, actor) {
      const reports = await loadReports(productId);
      const before = reports.find((report) => report.id === reportId);
      if (!before) return fail("NOT_FOUND", NO_REPORT_MESSAGE);
      if (before.version !== expectedVersion) return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
      if (before.role === "archived") {
        return fail("VALIDATION_FAILED", "That report is already archived.");
      }

      const at = now();
      const after: AdminCoaReport = {
        ...before,
        role: "archived",
        previousLabel: null,
        deletedAt: at.toISOString(),
        version: before.version + 1,
        updatedAt: at.toISOString(),
      };

      const written = await commit([
        {
          item: buildCoaReportItem(toSource(after, {})),
          condition: versionCondition(before.version),
          onConflict: "version",
        },
        auditStep(
          actor,
          "coa_report_archived",
          after,
          { role: { from: before.role, to: "archived" } },
          at,
        ),
      ]);
      if (!written.success) return written;

      return ok({ report: after, changedFields: ["role"] });
    },

    async restoreReport(productId, reportId, expectedVersion, actor) {
      const reports = await loadReports(productId);
      const before = reports.find((report) => report.id === reportId);
      if (!before) return fail("NOT_FOUND", NO_REPORT_MESSAGE);
      if (before.version !== expectedVersion) return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
      if (before.role !== "archived") {
        return fail("VALIDATION_FAILED", "That report is not archived.");
      }

      const at = now();
      const after: AdminCoaReport = {
        ...before,
        role: "current",
        deletedAt: null,
        version: before.version + 1,
        updatedAt: at.toISOString(),
      };

      const written = await commit([
        {
          item: buildCoaReportItem(toSource(after, {})),
          condition: versionCondition(before.version),
          onConflict: "version",
        },
        auditStep(
          actor,
          "coa_report_restored",
          after,
          { role: { from: "archived", to: "current" } },
          at,
        ),
      ]);
      if (!written.success) return written;

      return ok({ report: after, changedFields: ["role"] });
    },

    async setPrevious(productId, reportId, expectedVersion, rawLabel, actor) {
      const label = validate(previousLabelSchema.safeParse(rawLabel));
      if (!label.success) {
        return fail("VALIDATION_FAILED", VALIDATION_MESSAGE, {
          fieldErrors: { previousLabel: label.fieldErrors?.form ?? [] },
        });
      }

      const reports = await loadReports(productId);
      const before = reports.find((report) => report.id === reportId);
      if (!before) return fail("NOT_FOUND", NO_REPORT_MESSAGE);
      if (before.version !== expectedVersion) return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
      if (before.role !== "archived") {
        return fail("VALIDATION_FAILED", "Only an archived report can be set as the previous one.");
      }

      // Today's rule (getPreviousReport): every file hosted here, and reports from both labs.
      if (!wouldShowAsPrevious(reports, before)) {
        return fail(
          "VALIDATION_FAILED",
          "This report cannot be the Previous certificate: it needs a file hosted here, and the product needs reports from both labs, all with files.",
        );
      }

      const at = now();
      const stamp = at.toISOString();
      const after: AdminCoaReport = {
        ...before,
        role: "previous",
        previousLabel: label.data ?? null,
        deletedAt: null,
        version: before.version + 1,
        updatedAt: stamp,
      };

      const steps: CoaWriteStep[] = [
        {
          item: buildCoaReportItem(toSource(after, {})),
          condition: versionCondition(before.version),
          onConflict: "version",
        },
      ];

      // One previous certificate at a time: the one it replaces goes back to the archive.
      const replaced = reports.find((report) => report.role === "previous");
      if (replaced) {
        steps.push({
          item: buildCoaReportItem(
            toSource(
              {
                ...replaced,
                role: "archived",
                previousLabel: null,
                deletedAt: stamp,
                version: replaced.version + 1,
                updatedAt: stamp,
              },
              {},
            ),
          ),
          condition: versionCondition(replaced.version),
          onConflict: "version",
        });
      }

      steps.push(
        auditStep(
          actor,
          "coa_previous_set",
          after,
          {
            role: { from: "archived", to: "previous" },
            previousLabel: { from: null, to: after.previousLabel },
            replacedReportId: { from: replaced?.id ?? null, to: null },
          },
          at,
        ),
      );

      const written = await commit(steps);
      if (!written.success) return written;

      return ok({ report: after, changedFields: ["role"] });
    },
  };

  return service;
}
