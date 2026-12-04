"use server";

import { searchQuerySchema } from "@/features/admin/search/validation/search.schema";
import { getSearchService } from "@/features/admin/search/services/container.server";
import type { SearchOutcome } from "@/features/admin/search/types";
import { requireAdmin } from "@/lib/admin/authorize.server";

const UNAVAILABLE = "Search is not available right now. Try again in a moment.";

/**
 * Read-only search for the command palette. The role is checked here and decides which groups are
 * searched at all; the palette's own filtering is only for display. The text is validated again
 * (2 to 60 characters) and is never logged.
 */
export async function searchAdminAction(query: unknown): Promise<SearchOutcome> {
  const session = await requireAdmin({ role: "editor" });

  const parsed = searchQuerySchema.safeParse(query);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? UNAVAILABLE };
  }

  try {
    return await getSearchService().search(session.role, parsed.data);
  } catch {
    return { success: false, message: UNAVAILABLE };
  }
}
