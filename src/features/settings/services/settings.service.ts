import {
  SETTINGS_READ_TIMEOUT_MS,
  SETTINGS_RETRY_TIMEOUT_MS,
} from "@/features/settings/constants/defaults";
import {
  defaultPublicSettings,
  resolvePublicSettings,
  resolveRecipients,
  type PauseState,
  type PublicSettings,
} from "@/features/settings/utils/resolveSettings";
import type { Item } from "@/lib/dynamodb/entities";
import { logger } from "@/lib/logger";

import type { SettingsRepository } from "./settings.repository";

/**
 * The site's way to read settings (D50). Every method has a short timeout and falls back to the
 * code defaults or the Amplify value on any error, so a slow or unreachable table can never fail
 * an inquiry, blank a page or break a build. A timeout is retried once (a cold start can be slow);
 * the fallback is logged.
 */

export interface SettingsService {
  /** Everything the public pages need. Never throws. */
  getPublic(): Promise<PublicSettings>;
  /** The pause as it is right now, read fresh. Never throws; unknown means not paused. */
  getPause(): Promise<PauseState>;
  /** Saved recipients, or the Amplify list. Never throws, never empty when Amplify has any. */
  getRecipients(): Promise<string[]>;
}

export interface SettingsServiceDeps {
  repository: SettingsRepository;
  /** `NEXT_PUBLIC_CONTACT_EMAIL`. */
  envContactEmail: string | undefined;
  /** `INQUIRY_NOTIFICATION_TO`, already split. */
  envRecipients: readonly string[];
  now?: () => Date;
  /** Wait for the first read. */
  timeoutMs?: number;
  /** Wait for the single retry after a timeout. */
  retryTimeoutMs?: number;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("settings read timed out")), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export function createSettingsService({
  repository,
  envContactEmail,
  envRecipients,
  now = () => new Date(),
  timeoutMs = SETTINGS_READ_TIMEOUT_MS,
  retryTimeoutMs = SETTINGS_RETRY_TIMEOUT_MS,
}: SettingsServiceDeps): SettingsService {
  async function read(purpose: string): Promise<Item[] | null> {
    for (const [attempt, waitMs] of [timeoutMs, retryTimeoutMs].entries()) {
      try {
        return await withTimeout(repository.listGroups(), waitMs);
      } catch (error) {
        logger.warn("settings_read_failed", { purpose, attempt: attempt + 1, error });
      }
    }
    return null;
  }

  return {
    async getPublic() {
      const items = await read("public");
      return items
        ? resolvePublicSettings(items, { envContactEmail, now: now() })
        : defaultPublicSettings(envContactEmail);
    },

    async getPause() {
      const items = await read("pause");
      return (
        items
          ? resolvePublicSettings(items, { envContactEmail, now: now() })
          : defaultPublicSettings(envContactEmail)
      ).pause;
    },

    async getRecipients() {
      const items = await read("recipients");
      const saved = items ? resolveRecipients(items) : undefined;
      if (saved) return saved;

      if (items) logger.warn("settings_recipients_fallback_to_env", { reason: "none_saved" });
      return [...envRecipients];
    },
  };
}
