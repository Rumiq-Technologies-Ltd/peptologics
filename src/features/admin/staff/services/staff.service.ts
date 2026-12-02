import type { AuditInput } from "@/features/admin/services/audit.service";
import {
  StaffDirectoryError,
  type StaffDirectory,
  type StaffDirectoryErrorKind,
  type StaffUser,
} from "@/lib/admin/staffDirectory";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceFailure, type ServiceResult } from "@/types/result";

import type { StaffActor, StaffMember } from "../types";
import { inviteStaffSchema, staffIdSchema, staffRoleSchema } from "../validation/staff.schema";

/**
 * Staff management (D47, ADR-043). Owner only: the action layer checks the role, and this
 * service holds the rules that protect the Owners themselves.
 *
 * - An Owner cannot change or turn off themself.
 * - The last enabled Owner can never be demoted or turned off.
 * - A person in both groups counts as an Owner.
 * - A role change or turning someone off also signs them out everywhere; their current access
 *   token can still work for up to 30 minutes, which the screen says.
 *
 * Cognito has no transaction, so two Owners acting in the same second could both pass the
 * last-Owner check. The list is re-read just before each write to keep that window small.
 */

export interface StaffServiceDeps {
  directory: StaffDirectory;
  /** Writes one audit line. Never throws (the real one logs and swallows). */
  audit: (input: AuditInput) => Promise<void>;
}

export interface StaffService {
  list(actor: Pick<StaffActor, "sub">): Promise<ServiceResult<StaffMember[]>>;
  invite(input: unknown, actor: StaffActor): Promise<ServiceResult<null>>;
  resendInvite(id: unknown, actor: StaffActor): Promise<ServiceResult<null>>;
  changeRole(id: unknown, role: unknown, actor: StaffActor): Promise<ServiceResult<null>>;
  turnOff(id: unknown, actor: StaffActor): Promise<ServiceResult<null>>;
  turnOn(id: unknown, actor: StaffActor): Promise<ServiceResult<null>>;
}

const FRIENDLY: Record<StaffDirectoryErrorKind, string> = {
  exists: "Someone with that email address is already on the staff list.",
  not_found: "That person could not be found. Reload the list.",
  invalid: "That request could not be completed. Check the email address and try again.",
  throttled: "Too many requests just now. Wait a minute and try again.",
  denied: "The site is not allowed to manage staff yet. Tell the developer.",
  partial:
    "The person was created, but could not be given a role. Find them in the list and set their role.",
  unavailable: "Staff could not be reached. Try again in a moment.",
};

const NOT_VALID = "That request was not valid.";
const LAST_OWNER = "There must always be at least one active Owner.";

/** True when `user` is an enabled Owner (a person in both groups counts as an Owner). */
function isEnabledOwner(user: StaffUser): boolean {
  return user.enabled && user.role === "owner";
}

function toMember(user: StaffUser, selfSub: string): StaffMember {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    isYou: user.sub === selfSub,
  };
}

function auditTarget(user: Pick<StaffUser, "email" | "sub">): string {
  return `${user.email} (${user.sub})`;
}

function isFailure(value: unknown): value is ServiceFailure {
  return typeof value === "object" && value !== null && "success" in value;
}

export function createStaffService({ directory, audit }: StaffServiceDeps): StaffService {
  function directoryFailure(error: unknown, operation: string, requestId: string): ServiceFailure {
    const known = error instanceof StaffDirectoryError ? error : null;
    // Only Cognito's error name is logged: no email, no message text.
    logger.error("admin_staff_directory_failed", {
      operation,
      requestId,
      kind: known?.kind ?? "unknown",
      detail: known?.detail ?? "unknown",
    });
    const kind = known?.kind ?? "unavailable";
    return fail(kind === "not_found" ? "NOT_FOUND" : "UNEXPECTED", FRIENDLY[kind]);
  }

  /** Loads the people and finds the target. */
  async function load(
    rawId: unknown,
  ): Promise<{ users: StaffUser[]; target: StaffUser } | ServiceFailure> {
    const id = staffIdSchema.safeParse(rawId);
    if (!id.success) return fail("VALIDATION_FAILED", NOT_VALID);

    const users = await directory.listUsers();
    const target = users.find((user) => user.id === id.data);
    if (!target) return fail("NOT_FOUND", FRIENDLY.not_found);
    return { users, target };
  }

  function isLastOwner(users: StaffUser[], target: StaffUser): boolean {
    return isEnabledOwner(target) && users.filter(isEnabledOwner).length <= 1;
  }

  async function signOutQuietly(id: string, requestId: string): Promise<void> {
    try {
      await directory.signOutEverywhere(id);
    } catch (error) {
      // The change itself is done; the person is simply signed out when their token expires.
      logger.warn("admin_staff_sign_out_failed", {
        requestId,
        detail: error instanceof StaffDirectoryError ? error.detail : "unknown",
      });
    }
  }

  return {
    async list(actor) {
      try {
        const users = await directory.listUsers();
        const members = users
          .map((user) => toMember(user, actor.sub))
          .sort((a, b) => a.email.localeCompare(b.email));
        return ok(members);
      } catch (error) {
        return directoryFailure(error, "list", "n/a");
      }
    },

    async invite(input, actor) {
      const parsed = inviteStaffSchema.safeParse(input);
      if (!parsed.success) {
        const fieldErrors: Record<string, string[]> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? "form");
          fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
        }
        return fail("VALIDATION_FAILED", "Check the highlighted fields.", { fieldErrors });
      }

      try {
        const created = await directory.invite(parsed.data.email, parsed.data.role);
        await audit({
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "staff_invited",
          target: auditTarget({ email: parsed.data.email, sub: created.sub }),
          changes: { role: { from: null, to: parsed.data.role } },
          requestId: actor.requestId,
        });
        return ok(null);
      } catch (error) {
        return directoryFailure(error, "invite", actor.requestId);
      }
    },

    async resendInvite(rawId, actor) {
      try {
        const found = await load(rawId);
        if (isFailure(found)) return found;
        const { target } = found;

        if (target.status !== "invited") {
          return fail(
            "VALIDATION_FAILED",
            "Only people who have not signed in yet can be re-invited.",
          );
        }

        await directory.resendInvite(target.email);
        await audit({
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "staff_invite_sent_again",
          target: auditTarget(target),
          requestId: actor.requestId,
        });
        return ok(null);
      } catch (error) {
        return directoryFailure(error, "resendInvite", actor.requestId);
      }
    },

    async changeRole(rawId, rawRole, actor) {
      const role = staffRoleSchema.safeParse(rawRole);
      if (!role.success) return fail("VALIDATION_FAILED", "Choose Owner or Editor.");

      try {
        const found = await load(rawId);
        if (isFailure(found)) return found;
        const { users, target } = found;

        if (target.sub === actor.sub) {
          return fail("VALIDATION_FAILED", "You cannot change your own role.");
        }
        if (target.role === role.data) {
          return fail("VALIDATION_FAILED", "They already have that role.");
        }
        if (role.data !== "owner" && isLastOwner(users, target)) {
          return fail("VALIDATION_FAILED", LAST_OWNER);
        }

        await directory.setRole(target.id, role.data, target.groups);
        await signOutQuietly(target.id, actor.requestId);
        await audit({
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "staff_role_changed",
          target: auditTarget(target),
          changes: { role: { from: target.role, to: role.data } },
          requestId: actor.requestId,
        });
        return ok(null);
      } catch (error) {
        return directoryFailure(error, "changeRole", actor.requestId);
      }
    },

    async turnOff(rawId, actor) {
      try {
        const found = await load(rawId);
        if (isFailure(found)) return found;
        const { users, target } = found;

        if (target.sub === actor.sub) {
          return fail("VALIDATION_FAILED", "You cannot turn off your own account.");
        }
        if (!target.enabled) return fail("VALIDATION_FAILED", "They are already turned off.");
        if (isLastOwner(users, target)) return fail("VALIDATION_FAILED", LAST_OWNER);

        await directory.disable(target.id);
        await signOutQuietly(target.id, actor.requestId);
        await audit({
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "staff_disabled",
          target: auditTarget(target),
          requestId: actor.requestId,
        });
        return ok(null);
      } catch (error) {
        return directoryFailure(error, "turnOff", actor.requestId);
      }
    },

    async turnOn(rawId, actor) {
      try {
        const found = await load(rawId);
        if (isFailure(found)) return found;
        const { target } = found;

        if (target.enabled) return fail("VALIDATION_FAILED", "They are already turned on.");

        await directory.enable(target.id);
        await audit({
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "staff_enabled",
          target: auditTarget(target),
          requestId: actor.requestId,
        });
        return ok(null);
      } catch (error) {
        return directoryFailure(error, "turnOn", actor.requestId);
      }
    },
  };
}
