"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type {
  CompliancePreviewResult,
  SettingsActionResult,
  SettingsFailure,
} from "@/features/admin/settings/actions/actionResult";
import { getSettingsAdmin } from "@/features/admin/settings/services/container.server";
import type { TestEmailOutcome } from "@/features/admin/settings/types";
import { isSettingsGroup } from "@/features/settings/constants/registry";
import { requestId, requireAdmin } from "@/lib/admin/authorize.server";
import type { ServiceFailure } from "@/types/result";

/**
 * The server actions behind the admin Settings screen. Owner only, from our own origin, every one
 * (D50). Each is thin: check the role, call the service, refresh the site, answer in plain data.
 */

const versionSchema = z.number().int().min(0);

const INVALID: SettingsFailure = {
  success: false,
  message: "That request was not valid.",
  code: "VALIDATION_FAILED",
};

async function actor() {
  const session = await requireAdmin({ role: "owner", mutating: true });
  return { email: session.email, role: session.role, requestId: await requestId() };
}

function failure(result: ServiceFailure): SettingsFailure {
  const known = ["VALIDATION_FAILED", "VERSION_CONFLICT", "NOT_FOUND"] as const;
  const code = known.find((candidate) => candidate === result.code) ?? "ERROR";
  return { success: false, message: result.message, code, fieldErrors: result.fieldErrors };
}

/** Contact details, the pause and the age gate show on every public page: refresh them all. */
function refreshSite(): void {
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
}

export async function saveSettingsAction(
  group: string,
  expectedVersion: number,
  input: unknown,
  confirmed: boolean,
): Promise<SettingsActionResult> {
  const who = await actor();
  if (!isSettingsGroup(group) || !versionSchema.safeParse(expectedVersion).success) return INVALID;

  const result = await getSettingsAdmin().save({
    group,
    expectedVersion,
    input,
    confirmed: confirmed === true,
    actor: who,
  });
  if (!result.success) return failure(result);

  if (!result.data.changed) {
    return { success: true, message: "Nothing to save: no changes.", group: result.data.group };
  }
  refreshSite();
  return {
    success: true,
    message: "Saved. The site follows within about a minute.",
    group: result.data.group,
  };
}

export async function previewComplianceChangeAction(
  input: unknown,
): Promise<CompliancePreviewResult> {
  await requireAdmin({ role: "owner", mutating: true });
  const result = await getSettingsAdmin().previewCompliance(input);
  return result.success ? { success: true, preview: result.data } : failure(result);
}

export async function sendTestEmailAction(input: unknown): Promise<TestEmailOutcome> {
  const who = await actor();
  return getSettingsAdmin().sendTestEmail(input, who);
}
