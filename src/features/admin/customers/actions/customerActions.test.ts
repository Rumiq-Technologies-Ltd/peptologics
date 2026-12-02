import { beforeEach, describe, expect, it, vi } from "vitest";

import { roleSatisfies, type AdminRole } from "@/lib/admin/roles";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  service: {
    saveNotes: vi.fn(),
    saveTags: vi.fn(),
    exportCsv: vi.fn(),
    erase: vi.fn(),
    recalculate: vi.fn(),
  },
}));

vi.mock("@/lib/admin/authorize.server", () => ({
  requireAdmin: mocks.requireAdmin,
  requestId: async () => "req-1",
}));
vi.mock("@/features/admin/customers/services/container.server", () => ({
  getCustomerAdmin: () => mocks.service,
}));

import {
  eraseCustomerAction,
  exportCustomersAction,
  recalculateCustomerAction,
  saveCustomerNotesAction,
  saveCustomerTagsAction,
} from "@/features/admin/customers/actions/customerActions";

const ID = "11111111-1111-4111-8111-111111111111";

const OWNER_ONLY: [string, () => Promise<unknown>][] = [
  ["export", () => exportCustomersAction({})],
  ["erase", () => eraseCustomerAction(ID)],
  ["recalculate", () => recalculateCustomerAction(ID)],
];
const EDITOR_OK: [string, () => Promise<unknown>][] = [
  ["notes", () => saveCustomerNotesAction(ID, 0, "x")],
  ["tags", () => saveCustomerTagsAction(ID, 0, ["a"])],
];

/** The real role order, so an Editor is refused exactly as the server refuses one. */
function signedInAs(role: AdminRole): void {
  mocks.requireAdmin.mockImplementation(async (options: { role: AdminRole }) => {
    if (!roleSatisfies(role, options.role)) throw new Error("NEXT_REDIRECT /admin/owner-only");
    return { email: `${role}@example.com`, role };
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.service.saveNotes.mockResolvedValue({ success: true, data: { id: ID } });
  mocks.service.saveTags.mockResolvedValue({ success: true, data: { id: ID } });
  mocks.service.exportCsv.mockResolvedValue({ success: true, data: { csv: "a", count: 2 } });
  mocks.service.erase.mockResolvedValue({ success: true, data: { orders: 3 } });
  mocks.service.recalculate.mockResolvedValue({ success: true, data: null });
});

describe("Owner only: export, erase and recalculate (D49)", () => {
  it.each(OWNER_ONLY)("refuses an Editor on %s before doing anything", async (_name, run) => {
    signedInAs("editor");

    await expect(run()).rejects.toThrow("NEXT_REDIRECT");

    for (const fn of Object.values(mocks.service)) expect(fn).not.toHaveBeenCalled();
  });

  it.each(OWNER_ONLY)("requires the Owner and a same-origin write on %s", async (_name, run) => {
    signedInAs("owner");

    await run();

    expect(mocks.requireAdmin).toHaveBeenCalledWith({ role: "owner", mutating: true });
  });
});

describe("notes and tags are open to the Editor", () => {
  it.each(EDITOR_OK)("lets an Editor save %s", async (_name, run) => {
    signedInAs("editor");

    await expect(run()).resolves.toMatchObject({ success: true });
    expect(mocks.requireAdmin).toHaveBeenCalledWith({ role: "editor", mutating: true });
  });

  it("refuses a malformed id or version without calling the service", async () => {
    signedInAs("editor");

    expect(await saveCustomerNotesAction("not-an-id", 0, "x")).toMatchObject({ success: false });
    expect(await saveCustomerTagsAction(ID, -1, [])).toMatchObject({ success: false });
    expect(mocks.service.saveNotes).not.toHaveBeenCalled();
    expect(mocks.service.saveTags).not.toHaveBeenCalled();
  });
});

describe("results", () => {
  it("hands the export's file to the screen with a dated name", async () => {
    signedInAs("owner");

    const result = await exportCustomersAction({ q: "ada", sort: "inquiries" });

    expect(result).toMatchObject({
      success: true,
      message: "Exported 2 customers.",
      csv: { text: "a", count: 2 },
    });
    expect(result.success && result.csv?.filename).toMatch(/^customers-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(mocks.service.exportCsv).toHaveBeenCalledWith(
      expect.objectContaining({ search: "ada", sort: "inquiries" }),
      expect.objectContaining({ email: "owner@example.com", role: "owner", requestId: "req-1" }),
    );
  });

  it("reports how many orders an erase anonymised", async () => {
    signedInAs("owner");

    expect(await eraseCustomerAction(ID)).toMatchObject({ success: true, erasedOrders: 3 });
  });

  it("passes a service failure through with its code", async () => {
    signedInAs("editor");
    mocks.service.saveNotes.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "Reload.",
    });

    expect(await saveCustomerNotesAction(ID, 0, "x")).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });
  });
});
