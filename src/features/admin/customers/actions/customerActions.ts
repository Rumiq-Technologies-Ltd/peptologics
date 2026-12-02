"use server";

import { z } from "zod";

import type { CustomerActionResult } from "@/features/admin/customers/actions/actionResult";
import { getCustomerAdmin } from "@/features/admin/customers/services/container.server";
import { parseCustomerQuery } from "@/features/admin/customers/utils/customerList";
import { requestId, requireAdmin } from "@/lib/admin/authorize.server";
import type { AdminRole } from "@/lib/admin/roles";
import type { ServiceFailure } from "@/types/result";

/**
 * The server actions behind the admin customer screens. Each one is thin: check access from our
 * own origin, call the service, answer in plain data. Notes and tags are open to the Editor; the
 * export, the erase and the recalculation are Owner only, and an Editor never reaches the service.
 * Nothing here trusts what the browser sent.
 */

const idSchema = z.uuid();
const versionSchema = z.number().int().min(0);

async function actor(role: AdminRole) {
  const session = await requireAdmin({ role, mutating: true });
  return { email: session.email, role: session.role, requestId: await requestId() };
}

function failure(result: ServiceFailure): CustomerActionResult {
  const known = ["VALIDATION_FAILED", "VERSION_CONFLICT", "NOT_FOUND"] as const;
  const code = known.find((candidate) => candidate === result.code) ?? "ERROR";
  return { success: false, message: result.message, code, fieldErrors: result.fieldErrors };
}

function invalid(): CustomerActionResult {
  return { success: false, message: "That request was not valid.", code: "VALIDATION_FAILED" };
}

export async function saveCustomerNotesAction(
  customerId: string,
  expectedVersion: number,
  notes: unknown,
): Promise<CustomerActionResult> {
  const who = await actor("editor");
  if (
    !idSchema.safeParse(customerId).success ||
    !versionSchema.safeParse(expectedVersion).success
  ) {
    return invalid();
  }

  const result = await getCustomerAdmin().saveNotes(customerId, notes, expectedVersion, who);
  return result.success
    ? { success: true, customer: result.data, message: "Note saved." }
    : failure(result);
}

export async function saveCustomerTagsAction(
  customerId: string,
  expectedVersion: number,
  tags: unknown,
): Promise<CustomerActionResult> {
  const who = await actor("editor");
  if (
    !idSchema.safeParse(customerId).success ||
    !versionSchema.safeParse(expectedVersion).success
  ) {
    return invalid();
  }

  const result = await getCustomerAdmin().saveTags(customerId, tags, expectedVersion, who);
  return result.success
    ? { success: true, customer: result.data, message: "Tags saved." }
    : failure(result);
}

/** Owner only. `filter` is the list's address-bar parameters, so the file matches what was on screen. */
export async function exportCustomersAction(
  filter: Record<string, string | undefined>,
): Promise<CustomerActionResult> {
  const who = await actor("owner");

  const result = await getCustomerAdmin().exportCsv(parseCustomerQuery(filter), who);
  if (!result.success) return failure(result);

  const { csv, count } = result.data;
  const day = new Date().toISOString().slice(0, 10);

  return {
    success: true,
    message: `Exported ${count} ${count === 1 ? "customer" : "customers"}.`,
    csv: { text: csv, filename: `customers-${day}.csv`, count },
  };
}

/** Owner only. Irreversible. */
export async function eraseCustomerAction(customerId: string): Promise<CustomerActionResult> {
  const who = await actor("owner");
  if (!idSchema.safeParse(customerId).success) return invalid();

  const result = await getCustomerAdmin().erase(customerId, who);
  return result.success
    ? {
        success: true,
        erasedOrders: result.data.orders,
        message: "The customer's personal data has been erased.",
      }
    : failure(result);
}

/** Owner only. Rebuilds the totals from the orders. */
export async function recalculateCustomerAction(customerId: string): Promise<CustomerActionResult> {
  const who = await actor("owner");
  if (!idSchema.safeParse(customerId).success) return invalid();

  const result = await getCustomerAdmin().recalculate(customerId, who);
  return result.success ? { success: true, message: "Totals recalculated." } : failure(result);
}
