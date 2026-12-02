import "server-only";

import { cache } from "react";

import { parseRecipients } from "@/lib/email";
import { env } from "@/lib/env";

import { createDynamoSettingsRepository } from "./settings.repository.dynamodb";
import type { SettingsRepository } from "./settings.repository";
import { createSettingsService, type SettingsService } from "./settings.service";

/**
 * The public pages' and services' way in (Components → Services → Repository). The shared read is
 * cached per request, so the layout, the footer and the page cost one Query between them.
 */

let repository: SettingsRepository | undefined;

export function getSettingsRepository(): SettingsRepository {
  repository ??= createDynamoSettingsRepository();
  return repository;
}

let service: SettingsService | undefined;

export function getSettingsService(): SettingsService {
  service ??= createSettingsService({
    repository: getSettingsRepository(),
    envContactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || undefined,
    envRecipients: parseRecipients(env.INQUIRY_NOTIFICATION_TO ?? ""),
  });
  return service;
}

/** The public settings, read once per request. Falls back to the code defaults. */
export const getPublicSettings = cache(() => getSettingsService().getPublic());
