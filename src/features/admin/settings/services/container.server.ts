import "server-only";

import { getContentRepository } from "@/features/content/services/content.server";
import { createDynamoRateLimitRepository } from "@/features/inquiry/services/rate-limit.repository.dynamodb";
import { getSettingsRepository } from "@/features/settings/services/settings.server";
import { parseRecipients, sendEmail } from "@/lib/email";
import { env, isEmailConfigured } from "@/lib/env";

import { createSettingsAdminService, type SettingsAdminService } from "./settingsAdmin.service";

let service: SettingsAdminService | undefined;

/** Wires the admin Settings service once per server instance. */
export function getSettingsAdmin(): SettingsAdminService {
  service ??= createSettingsAdminService({
    repository: getSettingsRepository(),
    content: getContentRepository(),
    rateLimit: createDynamoRateLimitRepository(),
    sendEmail,
    emailFrom: env.INQUIRY_NOTIFICATION_FROM ?? "",
    emailOn: isEmailConfigured,
    fallback: {
      contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || null,
      recipients: parseRecipients(env.INQUIRY_NOTIFICATION_TO ?? ""),
    },
  });
  return service;
}
