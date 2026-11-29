import { beforeEach, describe, expect, it, vi } from "vitest";

import { roleSatisfies, type AdminRole } from "@/lib/admin/roles";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  recordAudit: vi.fn(),
  reports: {
    addReport: vi.fn(),
    updateReport: vi.fn(),
    archiveReport: vi.fn(),
    restoreReport: vi.fn(),
    setPrevious: vi.fn(),
  },
  files: { createUploadTicket: vi.fn(), finalizeUpload: vi.fn() },
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/admin/authorize.server", () => ({
  requireAdmin: mocks.requireAdmin,
  requestId: async () => "req-1",
}));
vi.mock("@/features/admin/services/audit.service", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/features/admin/lab-reports/services/container.server", () => ({
  getCoaAdmin: () => ({ reports: mocks.reports, files: mocks.files }),
}));

import {
  addReportAction,
  archiveReportAction,
  finalizeFileUploadAction,
  requestFileUploadAction,
  restoreReportAction,
  setPreviousReportAction,
  updateReportAction,
} from "@/features/admin/lab-reports/actions/coaActions";

const PRODUCT = "11111111-1111-4111-8111-111111111111";
const REPORT = "22222222-2222-4222-8222-222222222222";
const OUTCOME = { success: true, data: { report: { id: REPORT }, changedFields: ["lot"] } };

/** Calls every action once with valid arguments. */
const ALL_ACTIONS: [string, () => Promise<unknown>][] = [
  ["add", () => addReportAction(PRODUCT, {})],
  ["update", () => updateReportAction(PRODUCT, REPORT, 1, {})],
  ["archive", () => archiveReportAction(PRODUCT, REPORT, 1)],
  ["restore", () => restoreReportAction(PRODUCT, REPORT, 1)],
  ["set previous", () => setPreviousReportAction(PRODUCT, REPORT, 1, "")],
  ["request upload", () => requestFileUploadAction({ contentType: "application/pdf", size: 10 })],
  ["finalize upload", () => finalizeFileUploadAction("uploads/x")],
];

/** The real role order, so an Editor is refused exactly as the server refuses one. */
function signedInAs(role: AdminRole): void {
  mocks.requireAdmin.mockImplementation(async (options: { role: AdminRole }) => {
    if (!roleSatisfies(role, options.role)) throw new Error("NEXT_REDIRECT /admin/no-access");
    return { email: `${role}@example.com`, role };
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const service of [
    mocks.reports.addReport,
    mocks.reports.updateReport,
    mocks.reports.archiveReport,
    mocks.reports.restoreReport,
    mocks.reports.setPrevious,
  ]) {
    service.mockResolvedValue(OUTCOME);
  }
  mocks.files.createUploadTicket.mockResolvedValue({
    success: true,
    data: { key: "uploads/k", url: "u", headers: {} },
  });
  mocks.files.finalizeUpload.mockResolvedValue({
    success: true,
    data: { fileUrl: "f", key: "coa/k.pdf" },
  });
});

describe("access (Owner only, D42)", () => {
  it("every action asks for an owner and a same-origin request", async () => {
    signedInAs("owner");

    for (const [, call] of ALL_ACTIONS) await call();

    expect(mocks.requireAdmin).toHaveBeenCalledTimes(ALL_ACTIONS.length);
    for (const call of mocks.requireAdmin.mock.calls) {
      expect(call[0]).toEqual({ role: "owner", mutating: true });
    }
  });

  it.each(ALL_ACTIONS)(
    "refuses an Editor on %s, before any service is reached",
    async (_name, call) => {
      signedInAs("editor");

      await expect(call()).rejects.toThrow("NEXT_REDIRECT");

      for (const service of [...Object.values(mocks.reports), ...Object.values(mocks.files)]) {
        expect(service).not.toHaveBeenCalled();
      }
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
      expect(mocks.recordAudit).not.toHaveBeenCalled();
    },
  );
});

describe("writes", () => {
  beforeEach(() => signedInAs("owner"));

  it("passes the owner as the actor and refreshes Lab Testing after a save", async () => {
    const result = await addReportAction(PRODUCT, { labId: "axiom" });

    expect(result).toMatchObject({ success: true, message: "Report added." });
    expect(mocks.reports.addReport).toHaveBeenCalledWith(
      PRODUCT,
      { labId: "axiom" },
      { email: "owner@example.com", role: "owner", requestId: "req-1" },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/lab-testing");
  });

  it("returns a version conflict without refreshing the site", async () => {
    mocks.reports.archiveReport.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This report changed since you opened it. Reload.",
    });

    expect(await archiveReportAction(PRODUCT, REPORT, 1)).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("answers 'no changes' without a refresh when nothing changed", async () => {
    mocks.reports.updateReport.mockResolvedValue({
      success: true,
      data: { report: { id: REPORT }, changedFields: [] },
    });

    expect(await updateReportAction(PRODUCT, REPORT, 1, {})).toMatchObject({
      success: true,
      message: "Nothing to save: no changes.",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("refuses ids and versions that are not valid, without calling the service", async () => {
    expect(await archiveReportAction("nope", REPORT, 1)).toMatchObject({
      success: false,
      code: "VALIDATION_FAILED",
    });
    expect(await restoreReportAction(PRODUCT, REPORT, -1)).toMatchObject({ success: false });
    expect(await addReportAction("nope", {})).toMatchObject({ success: false });
    expect(mocks.reports.archiveReport).not.toHaveBeenCalled();
    expect(mocks.reports.addReport).not.toHaveBeenCalled();
  });
});

describe("uploads", () => {
  beforeEach(() => signedInAs("owner"));

  it("refuses a type or size outside the rules before asking for a ticket", async () => {
    expect(await requestFileUploadAction({ contentType: "image/gif", size: 10 })).toMatchObject({
      success: false,
    });
    expect(
      await requestFileUploadAction({ contentType: "application/pdf", size: 10 * 1024 * 1024 + 1 }),
    ).toMatchObject({ success: false });
    expect(mocks.files.createUploadTicket).not.toHaveBeenCalled();
  });

  it("audits a finished upload with the stored key and no file contents", async () => {
    expect(await finalizeFileUploadAction("uploads/x")).toEqual({ success: true, fileUrl: "f" });
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "coa_file_uploaded",
        target: "coa/k.pdf",
        actorRole: "owner",
      }),
    );
  });
});
