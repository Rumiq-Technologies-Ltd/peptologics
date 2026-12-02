import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  StaffDirectoryError,
  type StaffDirectory,
  type StaffUser,
} from "@/lib/admin/staffDirectory";

import { createStaffService } from "./staff.service";
import type { StaffActor } from "../types";

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

function user(over: Partial<StaffUser> & Pick<StaffUser, "id">): StaffUser {
  return {
    sub: `sub-${over.id}`,
    email: `${over.id}@example.com`,
    role: "editor",
    groups: [over.role ?? "editor"],
    enabled: true,
    status: "active",
    createdAt: "2026-12-01T10:00:00.000Z",
    ...over,
  };
}

const ME = user({ id: "me", role: "owner", groups: ["owner"] });
const actor: StaffActor = {
  sub: ME.sub,
  email: ME.email,
  role: "owner",
  requestId: "req-1",
};

let users: StaffUser[];
let directory: { [K in keyof StaffDirectory]: ReturnType<typeof vi.fn> };
const audit = vi.fn();

function service() {
  return createStaffService({ directory: directory as unknown as StaffDirectory, audit });
}

beforeEach(() => {
  vi.clearAllMocks();
  users = [ME, user({ id: "ed" }), user({ id: "boss", role: "owner", groups: ["owner"] })];
  directory = {
    listUsers: vi.fn(async () => users),
    invite: vi.fn(async () => ({ id: "new", sub: "sub-new" })),
    resendInvite: vi.fn(async () => undefined),
    setRole: vi.fn(async () => undefined),
    disable: vi.fn(async () => undefined),
    enable: vi.fn(async () => undefined),
    signOutEverywhere: vi.fn(async () => undefined),
  };
});

describe("list", () => {
  it("returns only email, role, status and created date, sorted, and marks the caller", async () => {
    const result = await service().list({ sub: ME.sub });
    expect(result).toMatchObject({ success: true });
    if (!result.success) return;

    expect(result.data.map((member) => member.email)).toEqual([
      "boss@example.com",
      "ed@example.com",
      "me@example.com",
    ]);
    expect(Object.keys(result.data[0]).sort()).toEqual(
      ["createdAt", "email", "id", "isYou", "role", "status"].sort(),
    );
    expect(result.data.find((member) => member.isYou)?.email).toBe("me@example.com");
  });

  it("answers with a friendly message when Cognito fails", async () => {
    directory.listUsers.mockRejectedValue(new StaffDirectoryError("denied", "listUsers", "X"));
    const result = await service().list({ sub: ME.sub });
    expect(result).toMatchObject({ success: false });
    if (!result.success) expect(result.message).not.toMatch(/Cognito|AccessDenied/);
  });
});

describe("invite", () => {
  it("normalises the email, invites, and audits with email and sub", async () => {
    const result = await service().invite(
      { email: "  New.Person@Example.COM ", role: "editor" },
      actor,
    );

    expect(result.success).toBe(true);
    expect(directory.invite).toHaveBeenCalledWith("new.person@example.com", "editor");
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorEmail: "me@example.com",
        action: "staff_invited",
        target: "new.person@example.com (sub-new)",
        changes: { role: { from: null, to: "editor" } },
      }),
    );
  });

  it.each([
    [{ email: "", role: "editor" }, "email"],
    [{ email: "not-an-email", role: "editor" }, "email"],
    [{ email: "a@example.com", role: "admin" }, "role"],
    [{ email: "a b@example.com", role: "editor" }, "email"],
  ])("refuses %j with a field error and calls nothing", async (input, field) => {
    const result = await service().invite(input, actor);
    expect(result).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    if (!result.success) expect(result.fieldErrors?.[field]).toBeTruthy();
    expect(directory.invite).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it.each([
    ["exists", /already on the staff list/],
    ["throttled", /Too many requests/],
    ["denied", /not allowed to manage staff/],
    ["partial", /could not be given a role/],
    ["unavailable", /could not be reached/],
  ] as const)("maps a %s failure to a friendly message", async (kind, pattern) => {
    directory.invite.mockRejectedValue(new StaffDirectoryError(kind, "invite", "SomeCognitoName"));
    const result = await service().invite({ email: "a@example.com", role: "editor" }, actor);
    expect(result).toMatchObject({ success: false });
    if (!result.success) {
      expect(result.message).toMatch(pattern);
      expect(result.message).not.toMatch(/SomeCognitoName|Exception/);
    }
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("resendInvite", () => {
  it("resends to an invited person and audits staff_invite_sent_again", async () => {
    users.push(user({ id: "inv", status: "invited" }));
    const result = await service().resendInvite("inv", actor);

    expect(result.success).toBe(true);
    expect(directory.resendInvite).toHaveBeenCalledWith("inv@example.com");
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "staff_invite_sent_again",
        target: "inv@example.com (sub-inv)",
      }),
    );
  });

  it("refuses someone who has already signed in", async () => {
    const result = await service().resendInvite("ed", actor);
    expect(result).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    expect(directory.resendInvite).not.toHaveBeenCalled();
  });
});

describe("changeRole", () => {
  it("changes the role, signs the person out, and audits old → new", async () => {
    const result = await service().changeRole("ed", "owner", actor);

    expect(result.success).toBe(true);
    expect(directory.setRole).toHaveBeenCalledWith("ed", "owner", ["editor"]);
    expect(directory.signOutEverywhere).toHaveBeenCalledWith("ed");
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "staff_role_changed",
        changes: { role: { from: "editor", to: "owner" } },
      }),
    );
  });

  it("refuses an Owner changing their own role", async () => {
    const result = await service().changeRole("me", "editor", actor);
    expect(result).toMatchObject({ success: false, message: "You cannot change your own role." });
    expect(directory.setRole).not.toHaveBeenCalled();
  });

  it("protects the last enabled Owner", async () => {
    // The only other Owner is turned off, so "boss" is now the last active one.
    users = [
      ME,
      user({ id: "boss", role: "owner", groups: ["owner"] }),
      user({ id: "gone", role: "owner", groups: ["owner"], enabled: false, status: "off" }),
    ];
    const other: StaffActor = { ...actor, sub: "sub-someone-else" };

    const result = await service().changeRole("me", "editor", other);
    // Two enabled owners (me, boss) -> allowed; now remove boss and try to demote me.
    expect(result.success).toBe(true);

    users = [
      ME,
      user({ id: "gone", role: "owner", groups: ["owner"], enabled: false, status: "off" }),
    ];
    directory.setRole.mockClear();
    const refused = await service().changeRole("me", "editor", other);
    expect(refused).toMatchObject({
      success: false,
      message: expect.stringMatching(/at least one active Owner/),
    });
    expect(directory.setRole).not.toHaveBeenCalled();
  });

  it("counts a person in both groups as an Owner", async () => {
    users = [user({ id: "both", role: "owner", groups: ["owner", "editor"] }), user({ id: "ed" })];
    const other: StaffActor = { ...actor, sub: "sub-someone-else" };

    const refused = await service().changeRole("both", "editor", other);
    expect(refused).toMatchObject({ success: false });
    expect(directory.setRole).not.toHaveBeenCalled();
  });

  it("refuses an unknown role and an unknown person", async () => {
    expect(await service().changeRole("ed", "admin", actor)).toMatchObject({ success: false });
    expect(await service().changeRole("nobody", "owner", actor)).toMatchObject({
      success: false,
      code: "NOT_FOUND",
    });
  });

  it("still succeeds when only the sign-out fails", async () => {
    directory.signOutEverywhere.mockRejectedValue(new StaffDirectoryError("unavailable", "x", "Y"));
    expect((await service().changeRole("ed", "owner", actor)).success).toBe(true);
    expect(audit).toHaveBeenCalled();
  });
});

describe("turnOff and turnOn", () => {
  it("turns someone off, signs them out everywhere and audits it", async () => {
    const result = await service().turnOff("ed", actor);

    expect(result.success).toBe(true);
    expect(directory.disable).toHaveBeenCalledWith("ed");
    expect(directory.signOutEverywhere).toHaveBeenCalledWith("ed");
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: "staff_disabled" }));
  });

  it("refuses an Owner turning themself off", async () => {
    const result = await service().turnOff("me", actor);
    expect(result).toMatchObject({
      success: false,
      message: "You cannot turn off your own account.",
    });
    expect(directory.disable).not.toHaveBeenCalled();
  });

  it("protects the last enabled Owner", async () => {
    users = [ME, user({ id: "ed" })];
    const other: StaffActor = { ...actor, sub: "sub-someone-else" };
    const result = await service().turnOff("me", other);
    expect(result).toMatchObject({ success: false });
    expect(directory.disable).not.toHaveBeenCalled();
  });

  it("turns someone back on and audits it", async () => {
    users.push(user({ id: "off", enabled: false, status: "off" }));
    const result = await service().turnOn("off", actor);

    expect(result.success).toBe(true);
    expect(directory.enable).toHaveBeenCalledWith("off");
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: "staff_enabled" }));
  });

  it("refuses to turn on someone who is already on", async () => {
    expect(await service().turnOn("ed", actor)).toMatchObject({ success: false });
  });
});
