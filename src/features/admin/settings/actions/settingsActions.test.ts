import { beforeEach, describe, expect, it, vi } from "vitest";

import { roleSatisfies, type AdminRole } from "@/lib/admin/roles";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  settings: { save: vi.fn(), previewCompliance: vi.fn(), sendTestEmail: vi.fn() },
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/admin/authorize.server", () => ({
  requireAdmin: mocks.requireAdmin,
  requestId: async () => "req-1",
}));
vi.mock("@/features/admin/settings/services/container.server", () => ({
  getSettingsAdmin: () => mocks.settings,
}));

import {
  previewComplianceChangeAction,
  saveSettingsAction,
  sendTestEmailAction,
} from "@/features/admin/settings/actions/settingsActions";

const GROUP = { id: "store", version: 1 };

/** The real role order, so an Editor is refused exactly as the server refuses one. */
function signedInAs(role: AdminRole): void {
  mocks.requireAdmin.mockImplementation(
    async (options: { role: AdminRole; mutating?: boolean }) => {
      if (!roleSatisfies(role, options.role)) throw new Error("NEXT_REDIRECT /admin/owner-only");
      return { email: `${role}@example.com`, role };
    },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  signedInAs("owner");
  mocks.settings.save.mockResolvedValue({ success: true, data: { group: GROUP, changed: true } });
  mocks.settings.previewCompliance.mockResolvedValue({
    success: true,
    data: { changes: [], asksVisitorsAgain: false, staleLegalPages: [] },
  });
  mocks.settings.sendTestEmail.mockResolvedValue({ status: "sent", message: "ok" });
});

describe("Editors are refused everywhere", () => {
  it.each([
    ["save", () => saveSettingsAction("store", 0, {}, false)],
    ["compliance preview", () => previewComplianceChangeAction({})],
    ["test email", () => sendTestEmailAction({ addresses: ["a@peptologics.com"] })],
  ])("refuses an Editor on %s before anything is read or written", async (_name, call) => {
    signedInAs("editor");
    await expect(call()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.settings.save).not.toHaveBeenCalled();
    expect(mocks.settings.previewCompliance).not.toHaveBeenCalled();
    expect(mocks.settings.sendTestEmail).not.toHaveBeenCalled();
  });

  it("asks for an Owner, from our own origin, on every action", async () => {
    await saveSettingsAction("store", 0, {}, false);
    await previewComplianceChangeAction({});
    await sendTestEmailAction({ addresses: [] });

    for (const [options] of mocks.requireAdmin.mock.calls) {
      expect(options).toEqual({ role: "owner", mutating: true });
    }
    expect(mocks.requireAdmin).toHaveBeenCalledTimes(3);
  });
});

describe("saveSettingsAction", () => {
  it("passes the Owner and the confirm to the service, then refreshes the whole site", async () => {
    const result = await saveSettingsAction("compliance", 2, { minimum_age: 18 }, true);

    expect(result).toMatchObject({ success: true });
    expect(mocks.settings.save).toHaveBeenCalledWith({
      group: "compliance",
      expectedVersion: 2,
      input: { minimum_age: 18 },
      confirmed: true,
      actor: { email: "owner@example.com", role: "owner", requestId: "req-1" },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("treats anything but a real true as not confirmed", async () => {
    await saveSettingsAction("compliance", 0, {}, "yes" as unknown as boolean);
    expect(mocks.settings.save.mock.calls[0]?.[0].confirmed).toBe(false);
  });

  it("rejects an unknown group and a bad version without calling the service", async () => {
    expect(await saveSettingsAction("payments", 0, {}, false)).toMatchObject({ success: false });
    expect(await saveSettingsAction("store", -1, {}, false)).toMatchObject({ success: false });
    expect(await saveSettingsAction("store", 1.5, {}, false)).toMatchObject({ success: false });
    expect(mocks.settings.save).not.toHaveBeenCalled();
  });

  it("does not refresh the site when nothing changed", async () => {
    mocks.settings.save.mockResolvedValue({
      success: true,
      data: { group: GROUP, changed: false },
    });
    const result = await saveSettingsAction("store", 1, {}, false);
    expect(result).toMatchObject({ success: true, message: "Nothing to save: no changes." });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("passes a validation failure or a conflict back in plain data", async () => {
    mocks.settings.save.mockResolvedValueOnce({
      success: false,
      code: "VERSION_CONFLICT",
      message: "These settings changed since you opened them. Reload.",
    });
    expect(await saveSettingsAction("store", 0, {}, false)).toEqual({
      success: false,
      code: "VERSION_CONFLICT",
      message: "These settings changed since you opened them. Reload.",
      fieldErrors: undefined,
    });

    mocks.settings.save.mockResolvedValueOnce({
      success: false,
      code: "VALIDATION_FAILED",
      message: "Check the highlighted fields and try again.",
      fieldErrors: { phone: ["Use digits."] },
    });
    expect(await saveSettingsAction("store", 0, {}, false)).toMatchObject({
      code: "VALIDATION_FAILED",
      fieldErrors: { phone: ["Use digits."] },
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
