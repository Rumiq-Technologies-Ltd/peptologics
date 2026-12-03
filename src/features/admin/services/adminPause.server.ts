import "server-only";

import { cache } from "react";

import { getSettingsService } from "@/features/settings/services/settings.server";

/**
 * The inquiry pause state, read once per request: the admin layout (banner) and the dashboard
 * both use it, so they cost one settings read between them. Never throws: an unreadable setting
 * means "not paused".
 */
export const getAdminPause = cache(() => getSettingsService().getPause());
