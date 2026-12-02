import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminRemoveUserFromGroupCommand,
  AdminUserGlobalSignOutCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
  ListUsersInGroupCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_COGNITO_USER_POOL_ID: "pool-1" } }));

import { createCognitoStaffDirectory, toStaffDirectoryError } from "./cognitoStaff.server";
import { StaffDirectoryError } from "./staffDirectory";

const cognito = mockClient(CognitoIdentityProviderClient);
const directory = createCognitoStaffDirectory(
  new CognitoIdentityProviderClient({ region: "us-east-1" }),
  "pool-1",
);

function namedError(name: string): Error {
  const error = new Error("raw Cognito text that must never reach a user");
  error.name = name;
  return error;
}

beforeEach(() => cognito.reset());
afterEach(() => cognito.reset());

describe("listUsers", () => {
  it("reads email, id, status, created date and groups, and nothing else", async () => {
    cognito
      .on(ListUsersInGroupCommand, { GroupName: "owner" })
      .resolves({ Users: [{ Username: "u1" }] })
      .on(ListUsersInGroupCommand, { GroupName: "editor" })
      .resolves({ Users: [{ Username: "u1" }, { Username: "u2" }] })
      .on(ListUsersCommand)
      .resolves({
        Users: [
          {
            Username: "u1",
            Enabled: true,
            UserStatus: "CONFIRMED",
            UserCreateDate: new Date("2026-12-01T10:00:00Z"),
            Attributes: [
              { Name: "email", Value: "Both@Example.com" },
              { Name: "sub", Value: "sub-1" },
              { Name: "phone_number", Value: "must-not-leak" },
            ],
          },
          {
            Username: "u2",
            Enabled: true,
            UserStatus: "FORCE_CHANGE_PASSWORD",
            Attributes: [
              { Name: "email", Value: "invited@example.com" },
              { Name: "sub", Value: "sub-2" },
            ],
          },
          {
            Username: "u3",
            Enabled: false,
            UserStatus: "CONFIRMED",
            Attributes: [
              { Name: "email", Value: "off@example.com" },
              { Name: "sub", Value: "sub-3" },
            ],
          },
        ],
      });

    const users = await directory.listUsers();

    // Both groups -> Owner; invited; no group and disabled -> off.
    expect(users.map((u) => [u.email, u.role, u.status])).toEqual([
      ["both@example.com", "owner", "active"],
      ["invited@example.com", "editor", "invited"],
      ["off@example.com", null, "off"],
    ]);
    expect(users[0].groups).toEqual(["owner", "editor"]);
    expect(JSON.stringify(users)).not.toContain("must-not-leak");
    const listCall = cognito.commandCalls(ListUsersCommand)[0].args[0].input;
    expect(listCall.AttributesToGet).toEqual(["email", "sub"]);
  });
});

describe("invite", () => {
  it("creates the user by email, has Cognito send the invitation, then adds the group", async () => {
    cognito.on(AdminCreateUserCommand).resolves({
      User: { Username: "new", Attributes: [{ Name: "sub", Value: "sub-new" }] },
    });
    cognito.on(AdminAddUserToGroupCommand).resolves({});

    expect(await directory.invite("a@example.com", "editor")).toEqual({
      id: "new",
      sub: "sub-new",
    });

    const create = cognito.commandCalls(AdminCreateUserCommand)[0].args[0].input;
    expect(create.MessageAction).toBeUndefined();
    expect(create.TemporaryPassword).toBeUndefined();
    expect(create.DesiredDeliveryMediums).toEqual(["EMAIL"]);
    expect(cognito.commandCalls(AdminAddUserToGroupCommand)[0].args[0].input.GroupName).toBe(
      "editor",
    );
  });

  it("reports a created person who could not be given a role as 'partial'", async () => {
    cognito.on(AdminCreateUserCommand).resolves({
      User: { Username: "new", Attributes: [{ Name: "sub", Value: "sub-new" }] },
    });
    cognito.on(AdminAddUserToGroupCommand).rejects(namedError("ResourceNotFoundException"));

    await expect(directory.invite("a@example.com", "owner")).rejects.toMatchObject({
      kind: "partial",
    });
  });
});

describe("resendInvite", () => {
  it("uses Cognito's own RESEND option", async () => {
    cognito.on(AdminCreateUserCommand).resolves({});
    await directory.resendInvite("inv@example.com");
    expect(cognito.commandCalls(AdminCreateUserCommand)[0].args[0].input).toMatchObject({
      Username: "inv@example.com",
      MessageAction: "RESEND",
    });
  });
});

describe("setRole, disable, enable, sign-out", () => {
  it("adds the new group before removing the old one", async () => {
    const order: string[] = [];
    cognito.on(AdminAddUserToGroupCommand).callsFake(async () => void order.push("add"));
    cognito.on(AdminRemoveUserFromGroupCommand).callsFake(async () => void order.push("remove"));

    await directory.setRole("u", "owner", ["editor"]);

    expect(order).toEqual(["add", "remove"]);
    expect(cognito.commandCalls(AdminRemoveUserFromGroupCommand)[0].args[0].input.GroupName).toBe(
      "editor",
    );
  });

  it("calls the matching Cognito action", async () => {
    cognito.on(AdminDisableUserCommand).resolves({});
    cognito.on(AdminEnableUserCommand).resolves({});
    cognito.on(AdminUserGlobalSignOutCommand).resolves({});

    await directory.disable("u");
    await directory.enable("u");
    await directory.signOutEverywhere("u");

    expect(cognito.commandCalls(AdminDisableUserCommand)).toHaveLength(1);
    expect(cognito.commandCalls(AdminEnableUserCommand)).toHaveLength(1);
    expect(cognito.commandCalls(AdminUserGlobalSignOutCommand)).toHaveLength(1);
  });
});

describe("error mapping", () => {
  it.each([
    ["UsernameExistsException", "exists"],
    ["UserNotFoundException", "not_found"],
    ["InvalidParameterException", "invalid"],
    ["TooManyRequestsException", "throttled"],
    ["LimitExceededException", "throttled"],
    ["AccessDeniedException", "denied"],
    ["SomethingElse", "unavailable"],
  ])("maps %s to %s and keeps only the error name", (name, kind) => {
    const mapped = toStaffDirectoryError("op", namedError(name));
    expect(mapped).toBeInstanceOf(StaffDirectoryError);
    expect(mapped.kind).toBe(kind);
    expect(mapped.message).not.toContain("raw Cognito text");
  });

  it("maps a failing call through the directory", async () => {
    cognito.on(AdminDisableUserCommand).rejects(namedError("UserNotFoundException"));
    await expect(directory.disable("u")).rejects.toMatchObject({ kind: "not_found" });
  });
});
