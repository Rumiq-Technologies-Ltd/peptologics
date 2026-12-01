"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { CoaActionResult } from "@/features/admin/lab-reports/actions/actionResult";
import { getCoaAdmin } from "@/features/admin/lab-reports/services/container.server";
import type { CoaChangeOutcome } from "@/features/admin/lab-reports/types";
import { isCoaUploadType, maxBytesFor } from "@/features/admin/lab-reports/utils/coaRules";
import { recordAudit } from "@/features/admin/services/audit.service";
import { ROUTES } from "@/constants/routes";
import { requestId, requireAdmin } from "@/lib/admin/authorize.server";
import type { ServiceFailure, ServiceResult } from "@/types/result";

/**
 * The server actions behind the admin lab-report screens. Each one is thin: check access (the
 * Owner only, from our own origin, D42), call the service, refresh the site, answer in plain data.
 * Business rules live in the service; nothing here trusts what the browser sent.
 */

const idSchema = z.uuid();
const versionSchema = z.number().int().min(0);

async function actor() {
  const session = await requireAdmin({ role: "owner", mutating: true });
  return { email: session.email, role: session.role, requestId: await requestId() };
}

function failure(result: ServiceFailure): CoaActionResult {
  const known = ["VALIDATION_FAILED", "VERSION_CONFLICT", "NOT_FOUND"] as const;
  const code = known.find((candidate) => candidate === result.code) ?? "ERROR";
  return { success: false, message: result.message, code, fieldErrors: result.fieldErrors };
}

function invalid(message = "That request was not valid."): CoaActionResult {
  return { success: false, message, code: "VALIDATION_FAILED" };
}

/**
 * Refreshes Lab Testing after a save. The page is cached for at most a minute (revalidate = 60,
 * D42), and this refreshes it in the origin straight away; the edge may hold one for that minute.
 */
async function finish(
  result: ServiceResult<CoaChangeOutcome>,
  okMessage: string,
): Promise<CoaActionResult> {
  if (!result.success) return failure(result);

  revalidatePath(ROUTES.labTesting);
  return { success: true, report: result.data.report, message: okMessage };
}

function validIds(productId: string, reportId: string, version: number): boolean {
  return (
    idSchema.safeParse(productId).success &&
    idSchema.safeParse(reportId).success &&
    versionSchema.safeParse(version).success
  );
}

export async function addReportAction(productId: string, input: unknown): Promise<CoaActionResult> {
  const who = await actor();
  if (!idSchema.safeParse(productId).success) return invalid();

  return finish(await getCoaAdmin().reports.addReport(productId, input, who), "Report added.");
}

export async function updateReportAction(
  productId: string,
  reportId: string,
  expectedVersion: number,
  input: unknown,
): Promise<CoaActionResult> {
  const who = await actor();
  if (!validIds(productId, reportId, expectedVersion)) return invalid();

  const result = await getCoaAdmin().reports.updateReport(
    productId,
    reportId,
    expectedVersion,
    input,
    who,
  );
  if (result.success && result.data.changedFields.length === 0) {
    return { success: true, report: result.data.report, message: "Nothing to save: no changes." };
  }
  return finish(result, "Saved.");
}

export async function archiveReportAction(
  productId: string,
  reportId: string,
  expectedVersion: number,
): Promise<CoaActionResult> {
  const who = await actor();
  if (!validIds(productId, reportId, expectedVersion)) return invalid();

  return finish(
    await getCoaAdmin().reports.archiveReport(productId, reportId, expectedVersion, who),
    "Archived. The report is hidden from Lab Testing and can be restored.",
  );
}

export async function restoreReportAction(
  productId: string,
  reportId: string,
  expectedVersion: number,
): Promise<CoaActionResult> {
  const who = await actor();
  if (!validIds(productId, reportId, expectedVersion)) return invalid();

  return finish(
    await getCoaAdmin().reports.restoreReport(productId, reportId, expectedVersion, who),
    "Restored. The report is back on Lab Testing.",
  );
}

export async function setPreviousReportAction(
  productId: string,
  reportId: string,
  expectedVersion: number,
  label: unknown,
): Promise<CoaActionResult> {
  const who = await actor();
  if (!validIds(productId, reportId, expectedVersion)) return invalid();

  return finish(
    await getCoaAdmin().reports.setPrevious(productId, reportId, expectedVersion, label, who),
    "Set as the Previous certificate.",
  );
}

export async function requestFileUploadAction(input: {
  contentType: string;
  size: number;
}): Promise<
  | { success: true; key: string; url: string; headers: Record<string, string> }
  | { success: false; message: string }
> {
  await actor();
  const { files } = getCoaAdmin();
  if (!files) return { success: false, message: "File upload is not set up in this environment." };

  if (typeof input?.contentType !== "string" || !isCoaUploadType(input.contentType)) {
    return { success: false, message: "Use a PDF, or a JPEG, PNG or WebP image." };
  }
  if (typeof input.size !== "number" || input.size > maxBytesFor(input.contentType)) {
    return { success: false, message: "That file is too large." };
  }

  const ticket = await files.createUploadTicket(input);
  return ticket.success
    ? { success: true, ...ticket.data }
    : { success: false, message: ticket.message };
}

export async function finalizeFileUploadAction(
  key: string,
): Promise<{ success: true; fileUrl: string } | { success: false; message: string }> {
  const who = await actor();
  const { files } = getCoaAdmin();
  if (!files) return { success: false, message: "File upload is not set up in this environment." };

  const result = await files.finalizeUpload(String(key));
  if (!result.success) return { success: false, message: result.message };

  await recordAudit({
    actorEmail: who.email,
    actorRole: who.role,
    action: "coa_file_uploaded",
    target: result.data.key,
    requestId: who.requestId,
  });

  return { success: true, fileUrl: result.data.fileUrl };
}
