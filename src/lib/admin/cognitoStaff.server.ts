import "server-only";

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
  type UserType,
} from "@aws-sdk/client-cognito-identity-provider";

import { awsClientDefaults } from "@/lib/aws/config";
import { env } from "@/lib/env";

import { ADMIN_ROLES, resolveAdminRole, type AdminRole } from "./roles";
import type { StaffDirectory, StaffDirectoryErrorKind, StaffUser } from "./staffDirectory";
import { StaffDirectoryError } from "./staffDirectory";

/**
 * The staff directory on Amazon Cognito (ADR-043). The site never sees or sets a password or an
 * authenticator code: Cognito creates the user and emails its own temporary password.
 *
 * Only the email, the user id, the status, the created date and the group names are read.
 * Credentials come from the server's IAM role; the calls it needs are listed in
 * docs/deployment.md.
 */

const PAGE_SIZE = 60;
/** A safety stop so a runaway pagination can never loop forever. */
const MAX_PAGES = 20;

/** Cognito error names mapped to the few kinds the service speaks about. Raw text never leaves. */
const ERROR_KINDS: Record<string, StaffDirectoryErrorKind> = {
  UsernameExistsException: "exists",
  UserNotFoundException: "not_found",
  InvalidParameterException: "invalid",
  InvalidPasswordException: "invalid",
  TooManyRequestsException: "throttled",
  LimitExceededException: "throttled",
  NotAuthorizedException: "denied",
  AccessDeniedException: "denied",
};

export function toStaffDirectoryError(operation: string, error: unknown): StaffDirectoryError {
  if (error instanceof StaffDirectoryError) return error;
  const name = error instanceof Error ? error.name : "";
  return new StaffDirectoryError(ERROR_KINDS[name] ?? "unavailable", operation, name);
}

function userOf(user: UserType, groupsByUsername: Map<string, string[]>): StaffUser | null {
  const username = user.Username;
  const attributes = new Map((user.Attributes ?? []).map((a) => [a.Name, a.Value]));
  const email = attributes.get("email");
  const sub = attributes.get("sub");
  if (!username || !email || !sub) return null;

  const groups = ADMIN_ROLES.filter((role) => groupsByUsername.get(username)?.includes(role));
  const enabled = user.Enabled !== false;
  const invited = user.UserStatus === "FORCE_CHANGE_PASSWORD";

  return {
    id: username,
    sub,
    email: email.toLowerCase(),
    role: resolveAdminRole(groups),
    groups,
    enabled,
    status: !enabled ? "off" : invited ? "invited" : "active",
    createdAt: user.UserCreateDate ? user.UserCreateDate.toISOString() : null,
  };
}

export function createCognitoStaffDirectory(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): StaffDirectory {
  async function run<T>(operation: string, call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      throw toStaffDirectoryError(operation, error);
    }
  }

  async function membersOf(group: AdminRole): Promise<string[]> {
    const usernames: string[] = [];
    let token: string | undefined;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const result = await client.send(
        new ListUsersInGroupCommand({
          UserPoolId: userPoolId,
          GroupName: group,
          Limit: 60,
          NextToken: token,
        }),
      );
      for (const user of result.Users ?? []) if (user.Username) usernames.push(user.Username);
      token = result.NextToken;
      if (!token) break;
    }
    return usernames;
  }

  return {
    listUsers: () =>
      run("listUsers", async () => {
        const groupsByUsername = new Map<string, string[]>();
        for (const role of ADMIN_ROLES) {
          for (const username of await membersOf(role)) {
            groupsByUsername.set(username, [...(groupsByUsername.get(username) ?? []), role]);
          }
        }

        const users: StaffUser[] = [];
        let token: string | undefined;
        for (let page = 0; page < MAX_PAGES; page += 1) {
          const result = await client.send(
            new ListUsersCommand({
              UserPoolId: userPoolId,
              Limit: PAGE_SIZE,
              AttributesToGet: ["email", "sub"],
              PaginationToken: token,
            }),
          );
          for (const user of result.Users ?? []) {
            const mapped = userOf(user, groupsByUsername);
            if (mapped) users.push(mapped);
          }
          token = result.PaginationToken;
          if (!token) break;
        }
        return users;
      }),

    invite: (email, role) =>
      run("invite", async () => {
        const created = await client.send(
          new AdminCreateUserCommand({
            UserPoolId: userPoolId,
            Username: email,
            // Verified, so the sign-in and forgotten-password flows can use the address.
            UserAttributes: [
              { Name: "email", Value: email },
              { Name: "email_verified", Value: "true" },
            ],
            DesiredDeliveryMediums: ["EMAIL"],
          }),
        );
        const username = created.User?.Username ?? email;
        const sub = created.User?.Attributes?.find((a) => a.Name === "sub")?.Value;
        if (!sub) throw new StaffDirectoryError("unavailable", "invite", "NoSub");

        try {
          await client.send(
            new AdminAddUserToGroupCommand({
              UserPoolId: userPoolId,
              Username: username,
              GroupName: role,
            }),
          );
        } catch (error) {
          // The person exists but has no role: say so, so staff can retry the role change.
          throw new StaffDirectoryError("partial", "invite", (error as Error).name);
        }
        return { id: username, sub };
      }),

    resendInvite: (email) =>
      run("resendInvite", async () => {
        await client.send(
          new AdminCreateUserCommand({
            UserPoolId: userPoolId,
            Username: email,
            // Cognito's own "send the welcome message again" option, not an email company.
            MessageAction: "RESEND",
            DesiredDeliveryMediums: ["EMAIL"],
          }),
        );
      }),

    setRole: (id, role, currentRoles) =>
      run("setRole", async () => {
        // Add the new group first, so the person is never left without a role.
        await client.send(
          new AdminAddUserToGroupCommand({ UserPoolId: userPoolId, Username: id, GroupName: role }),
        );
        for (const group of currentRoles.filter((current) => current !== role)) {
          await client.send(
            new AdminRemoveUserFromGroupCommand({
              UserPoolId: userPoolId,
              Username: id,
              GroupName: group,
            }),
          );
        }
      }),

    disable: (id) =>
      run("disable", async () => {
        await client.send(new AdminDisableUserCommand({ UserPoolId: userPoolId, Username: id }));
      }),

    enable: (id) =>
      run("enable", async () => {
        await client.send(new AdminEnableUserCommand({ UserPoolId: userPoolId, Username: id }));
      }),

    signOutEverywhere: (id) =>
      run("signOutEverywhere", async () => {
        await client.send(
          new AdminUserGlobalSignOutCommand({ UserPoolId: userPoolId, Username: id }),
        );
      }),
  };
}

let directory: StaffDirectory | undefined;

/** The staff directory for this server, built once. Null when the pool is not configured. */
export function getStaffDirectory(): StaffDirectory | null {
  const userPoolId = env.NEXT_PUBLIC_COGNITO_USER_POOL_ID;
  if (!userPoolId) return null;

  directory ??= createCognitoStaffDirectory(
    new CognitoIdentityProviderClient({ ...awsClientDefaults }),
    userPoolId,
  );
  return directory;
}
