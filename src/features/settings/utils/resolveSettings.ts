import {
  SETTINGS_DEFINITIONS,
  type SettingsContentByGroup,
  type SettingsGroupId,
} from "@/features/settings/constants/registry";
import { normalizeAddress } from "@/features/settings/validation/settings.schema";
import { SETTINGS_SK_PREFIX, type Item } from "@/lib/dynamodb/entities";
import { logger } from "@/lib/logger";

/**
 * Turns stored settings items into what the site uses (D50). Pure and total: any missing,
 * unreadable or invalid group gives the code default, and the fallback is logged. Nothing here
 * throws.
 */

export interface PauseState {
  /** True while the pause is on and its end time, if any, has not passed. */
  active: boolean;
  /** The owner's message. Empty when not active. */
  message: string;
  /** ISO date-time the pause ends by itself, or null. */
  endsAt: string | null;
}

export interface PublicSettings {
  /** The address shown on the site. Undefined shows nothing. */
  contactEmail: string | undefined;
  phone: string | undefined;
  address: string | undefined;
  replyTimeNote: string | undefined;
  minimumAge: number;
  reminderDays: number;
  /** Stored with the visitor's acknowledgement; raising it makes everyone confirm again. */
  ackVersion: number;
  pause: PauseState;
}

export interface ResolveOptions {
  /** The `NEXT_PUBLIC_CONTACT_EMAIL` value, used when no contact email is saved. */
  envContactEmail: string | undefined;
  now: Date;
}

/** The parsed content of one group, or its default when absent or unreadable. */
export function readGroup<G extends SettingsGroupId>(
  group: G,
  items: readonly Item[],
): SettingsContentByGroup[G] {
  const definition = SETTINGS_DEFINITIONS[group];
  const item = items.find((candidate) => candidate.SK === `${SETTINGS_SK_PREFIX}${group}`);
  if (!item) return definition.defaults;

  const parsed = definition.storedSchema.safeParse(item.content);
  if (parsed.success) return parsed.data;

  logger.warn("settings_group_unreadable", { group });
  return definition.defaults;
}

export function derivePause(content: SettingsContentByGroup["pause"], now: Date): PauseState {
  const endsAt = content.ends_at === "" ? null : content.ends_at;
  const ended = endsAt !== null && Date.parse(endsAt) <= now.getTime();
  if (!content.enabled || ended) return { active: false, message: "", endsAt };
  return { active: true, message: content.message.trim(), endsAt };
}

const orUndefined = (value: string): string | undefined => (value === "" ? undefined : value);

export function resolvePublicSettings(
  items: readonly Item[],
  { envContactEmail, now }: ResolveOptions,
): PublicSettings {
  const store = readGroup("store", items);
  const compliance = readGroup("compliance", items);

  return {
    contactEmail: orUndefined(store.contact_email) ?? envContactEmail,
    phone: orUndefined(store.phone),
    address: orUndefined(normalizeAddress(store.address)),
    replyTimeNote: orUndefined(store.reply_time_note),
    minimumAge: compliance.minimum_age,
    reminderDays: compliance.reminder_days,
    ackVersion: compliance.ack_version,
    pause: derivePause(readGroup("pause", items), now),
  };
}

/**
 * The saved recipients, or undefined when the list is missing, invalid or empty. The caller then
 * uses the Amplify value, so an inquiry can never go nowhere.
 */
export function resolveRecipients(items: readonly Item[]): string[] | undefined {
  const { addresses } = readGroup("recipients", items);
  return addresses.length > 0 ? addresses : undefined;
}

/** What a failed or slow read gives: the code defaults, not paused. */
export function defaultPublicSettings(envContactEmail: string | undefined): PublicSettings {
  return resolvePublicSettings([], { envContactEmail, now: new Date() });
}
