"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { DiscountActionResult } from "@/features/admin/discounts/actions/actionResult";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import type { DiscountChangeOutcome } from "@/features/admin/discounts/types";
import { requestId, requireAdmin } from "@/lib/admin/authorize.server";
import type { ServiceFailure, ServiceResult } from "@/types/result";

/**
 * The server actions behind the admin discount screens (D48). Each one is thin: check access (the
 * Owner only, from our own origin), call the service, refresh the site, answer in plain data.
 * Business rules live in the service; nothing here trusts what the browser sent.
 */

const idSchema = z.uuid();
const versionSchema = z.number().int().min(0);

async function actor() {
  const session = await requireAdmin({ role: "owner", mutating: true });
  return { email: session.email, role: session.role, requestId: await requestId() };
}

function failure(result: ServiceFailure): DiscountActionResult {
  const known = ["VALIDATION_FAILED", "VERSION_CONFLICT", "NOT_FOUND"] as const;
  const code = known.find((candidate) => candidate === result.code) ?? "ERROR";
  return { success: false, message: result.message, code, fieldErrors: result.fieldErrors };
}

function invalid(): DiscountActionResult {
  return { success: false, message: "That request was not valid.", code: "VALIDATION_FAILED" };
}

/**
 * Refreshes the public pages after a save: the strip, badges and cart read discounts from pages
 * cached for at most a minute (D39). Revalidating the root layout refreshes the origin straight
 * away; the edge may hold a page for its own minute.
 */
function finish(
  result: ServiceResult<DiscountChangeOutcome>,
  okMessage: string,
): DiscountActionResult {
  if (!result.success) return failure(result);

  revalidatePath("/", "layout");
  return { success: true, discount: result.data.discount, message: okMessage };
}

export async function createDiscountAction(input: unknown): Promise<DiscountActionResult> {
  const who = await actor();
  return finish(await getDiscountAdmin().create(input, who), "Discount created.");
}

export async function updateDiscountAction(
  id: string,
  expectedVersion: number,
  input: unknown,
): Promise<DiscountActionResult> {
  const who = await actor();
  if (!idSchema.safeParse(id).success || !versionSchema.safeParse(expectedVersion).success) {
    return invalid();
  }

  return finish(await getDiscountAdmin().update(id, expectedVersion, input, who), "Saved.");
}

export async function setDiscountTurnedOffAction(
  id: string,
  expectedVersion: number,
  turnedOff: boolean,
): Promise<DiscountActionResult> {
  const who = await actor();
  if (!idSchema.safeParse(id).success || !versionSchema.safeParse(expectedVersion).success) {
    return invalid();
  }

  return finish(
    await getDiscountAdmin().setTurnedOff(id, expectedVersion, turnedOff === true, who),
    turnedOff
      ? "Turned off. It no longer applies and the strip is back to the shipping line."
      : "Turned back on.",
  );
}
