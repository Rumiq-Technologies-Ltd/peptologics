"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ContentActionResult } from "@/features/admin/content/actions/actionResult";
import { getContentAdmin } from "@/features/admin/content/services/container.server";
import type { SectionSaveOutcome } from "@/features/admin/content/types";
import { recordAudit } from "@/features/admin/services/audit.service";
import {
  SECTIONS,
  sectionIdOf,
  type RefreshTarget,
  type SectionId,
} from "@/features/content/constants/registry";
import { isAllowedImageType, MAX_IMAGE_BYTES } from "@/features/admin/products/utils/imageRules";
import { requestId, requireAdmin } from "@/lib/admin/authorize.server";
import type { ServiceFailure, ServiceResult } from "@/types/result";

/**
 * The server actions behind the admin content screens. Each one is thin: find the section, check
 * access for that section (Owner for legal text and the compliance notices, Editor and Owner for
 * the rest, D46) from our own origin, call the service, refresh the pages, answer in plain data.
 * Nothing here trusts what the browser sent.
 */

const versionSchema = z.number().int().min(0);

const INVALID: ContentActionResult = {
  success: false,
  message: "That request was not valid.",
  code: "VALIDATION_FAILED",
};

/** Resolves the section and runs the access check its role requires; null for an unknown one. */
async function authorize(page: string, section: string) {
  const id =
    typeof page === "string" && typeof section === "string" ? sectionIdOf(page, section) : null;
  const session = await requireAdmin({
    role: id ? SECTIONS[id].access : "editor",
    mutating: true,
  });
  if (!id) return null;

  return { id, who: { email: session.email, role: session.role, requestId: await requestId() } };
}

function failure(result: ServiceFailure): ContentActionResult {
  const known = ["VALIDATION_FAILED", "VERSION_CONFLICT", "NOT_FOUND"] as const;
  const code = known.find((candidate) => candidate === result.code) ?? "ERROR";
  return { success: false, message: result.message, code, fieldErrors: result.fieldErrors };
}

/**
 * Refreshes the origin's copy of the affected pages. The pages are cached for at most a minute
 * (`revalidate = 60`, D39), so a save shows within about a minute at the edge.
 */
function refresh(target: RefreshTarget): void {
  if (target === "site") {
    revalidatePath("/", "layout");
    return;
  }
  for (const path of target.paths) revalidatePath(path);
}

function finish(
  id: SectionId,
  result: ServiceResult<SectionSaveOutcome>,
  message: string,
): ContentActionResult {
  if (!result.success) return failure(result);

  if (!result.data.changed) {
    return { success: true, message: "Nothing to save: no changes.", edit: result.data.edit };
  }
  refresh(SECTIONS[id].refresh);
  return { success: true, message, edit: result.data.edit };
}

export async function saveSectionAction(
  page: string,
  section: string,
  expectedVersion: number,
  input: unknown,
): Promise<ContentActionResult> {
  const checked = await authorize(page, section);
  if (!checked || !versionSchema.safeParse(expectedVersion).success) return INVALID;

  return finish(
    checked.id,
    await getContentAdmin().content.save(checked.id, expectedVersion, input, checked.who),
    "Saved. It is live now; pages refresh within about a minute.",
  );
}

export async function restorePreviousSectionAction(
  page: string,
  section: string,
  expectedVersion: number,
): Promise<ContentActionResult> {
  const checked = await authorize(page, section);
  if (!checked || !versionSchema.safeParse(expectedVersion).success) return INVALID;

  return finish(
    checked.id,
    await getContentAdmin().content.restorePrevious(checked.id, expectedVersion, checked.who),
    "Restored the previous version. It is live now; pages refresh within about a minute.",
  );
}

// --- Pictures ---------------------------------------------------------------------

export async function requestContentImageUploadAction(input: {
  contentType: string;
  size: number;
}): Promise<
  | { success: true; key: string; url: string; headers: Record<string, string> }
  | { success: false; message: string }
> {
  await requireAdmin({ role: "editor", mutating: true });
  const { images } = getContentAdmin();
  if (!images)
    return { success: false, message: "Picture upload is not set up in this environment." };

  if (typeof input?.contentType !== "string" || !isAllowedImageType(input.contentType)) {
    return { success: false, message: "Use a JPEG, PNG or WebP picture." };
  }
  if (typeof input.size !== "number" || input.size > MAX_IMAGE_BYTES) {
    return { success: false, message: "The picture must be 5 MB or smaller." };
  }

  const ticket = await images.createUploadTicket(input);
  return ticket.success
    ? { success: true, ...ticket.data }
    : { success: false, message: ticket.message };
}

export async function finalizeContentImageUploadAction(
  key: string,
): Promise<
  | { success: true; imageUrl: string; width: number; height: number }
  | { success: false; message: string }
> {
  const session = await requireAdmin({ role: "editor", mutating: true });
  const { images } = getContentAdmin();
  if (!images)
    return { success: false, message: "Picture upload is not set up in this environment." };

  const result = await images.finalizeUpload(String(key));
  if (!result.success) return { success: false, message: result.message };

  await recordAudit({
    actorEmail: session.email,
    actorRole: session.role,
    action: "content_image_uploaded",
    target: result.data.key,
    requestId: await requestId(),
  });

  return {
    success: true,
    imageUrl: result.data.imageUrl,
    width: result.data.width,
    height: result.data.height,
  };
}
