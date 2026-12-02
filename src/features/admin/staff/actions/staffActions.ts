"use server";

import { revalidatePath } from "next/cache";

import { getStaffService } from "@/features/admin/staff/services/container.server";
import type { StaffActionResult, StaffActor } from "@/features/admin/staff/types";
import { requestId, requireAdmin } from "@/lib/admin/authorize.server";
import type { ServiceResult } from "@/types/result";

/**
 * The server actions behind the Staff screen. Owner only, from our own origin, on every call:
 * hiding the page from Editors is a courtesy, this is the check. Each action is thin: find the
 * actor, call the service, refresh the list, answer in plain data.
 */

const UNAVAILABLE: StaffActionResult = {
  success: false,
  message: "Staff management is not set up in this environment.",
  code: "ERROR",
};

async function actAs(): Promise<{ actor: StaffActor } | null> {
  const session = await requireAdmin({ role: "owner", mutating: true });
  if (!getStaffService()) return null;
  return {
    actor: {
      sub: session.sub,
      email: session.email,
      role: session.role,
      requestId: await requestId(),
    },
  };
}

function finish(result: ServiceResult<null>, message: string): StaffActionResult {
  if (result.success) {
    revalidatePath("/admin/staff");
    return { success: true, message };
  }
  const code =
    result.code === "VALIDATION_FAILED" || result.code === "NOT_FOUND" ? result.code : "ERROR";
  return { success: false, message: result.message, code, fieldErrors: result.fieldErrors };
}

export async function inviteStaffAction(input: unknown): Promise<StaffActionResult> {
  const acting = await actAs();
  const service = getStaffService();
  if (!acting || !service) return UNAVAILABLE;

  return finish(
    await service.invite(input, acting.actor),
    "Invitation sent. They get an email from Amazon Cognito with a temporary password; it may land in spam.",
  );
}

export async function resendInviteAction(id: unknown): Promise<StaffActionResult> {
  const acting = await actAs();
  const service = getStaffService();
  if (!acting || !service) return UNAVAILABLE;

  return finish(
    await service.resendInvite(id, acting.actor),
    "Invitation sent again. The temporary password lasts 3 days.",
  );
}

export async function changeStaffRoleAction(
  id: unknown,
  role: unknown,
): Promise<StaffActionResult> {
  const acting = await actAs();
  const service = getStaffService();
  if (!acting || !service) return UNAVAILABLE;

  return finish(
    await service.changeRole(id, role, acting.actor),
    "Role changed. They are signed out; the change takes effect within 30 minutes.",
  );
}

export async function turnOffStaffAction(id: unknown): Promise<StaffActionResult> {
  const acting = await actAs();
  const service = getStaffService();
  if (!acting || !service) return UNAVAILABLE;

  return finish(
    await service.turnOff(id, acting.actor),
    "Turned off. They are signed out; their access ends within 30 minutes.",
  );
}

export async function turnOnStaffAction(id: unknown): Promise<StaffActionResult> {
  const acting = await actAs();
  const service = getStaffService();
  if (!acting || !service) return UNAVAILABLE;

  return finish(await service.turnOn(id, acting.actor), "Turned back on. They can sign in again.");
}
