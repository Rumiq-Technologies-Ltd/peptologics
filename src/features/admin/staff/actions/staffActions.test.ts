import { beforeEach, describe, expect, it, vi } from "vitest";

import { roleSatisfies, type AdminRole } from "@/lib/admin/roles";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  service: {
    list: vi.fn(),
    invite: vi.fn(),
    resendInvite: vi.fn(),
    changeRole: vi.fn(),
    turnOff: vi.fn(),
    turnOn: vi.fn(),
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/admin/authorize.server", () => ({
  requireAdmin: mocks.requireAdmin,
  requestId: async () => "req-1",
}));
vi.mock("@/features/admin/staff/services/container.server", () => ({
  getStaffService: () => mocks.service,
}));

import {
  changeStaffRoleAction,
  inviteStaffAction,
  resendInviteAction,
  turnOffStaffAction,
  turnOnStaffAction,
} from "@/features/admin/staff/actions/staffActions";

/** The real role order, so an Editor is refused exactly as the server refuses one. */
function signedInAs(role: AdminRole): void {
  mocks.requireAdmin.mockImplementation(
    async (options: { role: AdminRole; mutating?: boolean }) => {
      if (!roleSatisfies(role, options.role)) throw new Error("NEXT_REDIRECT /admin/owner-only");
      return { sub: "sub-me", email: `${role}@example.com`, role };
    },
  );
}

const ACTIONS: [string, () => Promise<unknown>, keyof typeof mocks.service][] = [
  ["invite", () => inviteStaffAction({ email: "a@example.com", role: "editor" }), "invite"],
  ["resend", () => resendInviteAction("u"), "resendInvite"],
  ["change role", () => changeStaffRoleAction("u", "owner"), "changeRole"],
  ["turn off", () => turnOffStaffAction("u"), "turnOff"],
  ["turn on", () => turnOnStaffAction("u"), "turnOn"],
];

beforeEach(() => {
  vi.clearAllMocks();
  for (const fn of Object.values(mocks.service))
    fn.mockResolvedValue({ success: true, data: null });
});

describe.each(ACTIONS)("%s", (_name, call, method) => {
  it("refuses an Editor before the service is reached", async () => {
    signedInAs("editor");
    await expect(call()).rejects.toThrow("owner-only");
    expect(mocks.service[method]).not.toHaveBeenCalled();
  });

  it("asks for an Owner from our own origin, then calls the service as that Owner", async () => {
    signedInAs("owner");
    const result = await call();

    expect(mocks.requireAdmin).toHaveBeenCalledWith({ role: "owner", mutating: true });
    expect(mocks.service[method]).toHaveBeenCalled();
    const actor = mocks.service[method].mock.calls[0].at(-1);
    expect(actor).toEqual({
      sub: "sub-me",
      email: "owner@example.com",
      role: "owner",
      requestId: "req-1",
    });
    expect(result).toMatchObject({ success: true });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/staff");
  });
});

describe("failures", () => {
  it("passes the service's friendly message through and refreshes nothing", async () => {
    signedInAs("owner");
    mocks.service.turnOff.mockResolvedValue({
      success: false,
      code: "VALIDATION_FAILED",
      message: "There must always be at least one active Owner.",
    });

    expect(await turnOffStaffAction("u")).toMatchObject({
      success: false,
      message: "There must always be at least one active Owner.",
      code: "VALIDATION_FAILED",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("says a role change takes effect within 30 minutes", async () => {
    signedInAs("owner");
    const result = await changeStaffRoleAction("u", "owner");
    expect(result).toMatchObject({ message: expect.stringContaining("30 minutes") });
  });
});
