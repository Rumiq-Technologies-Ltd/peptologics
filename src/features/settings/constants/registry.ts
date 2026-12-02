import type { z } from "zod";

import { DEFAULT_ACK_VERSION, DEFAULT_MINIMUM_AGE, DEFAULT_REMINDER_DAYS } from "./defaults";
import {
  complianceInputSchema,
  complianceStoredSchema,
  pauseSchema,
  recipientsSchema,
  storeSchema,
  type ComplianceSettings,
  type PauseSettings,
  type RecipientsSettings,
  type StoreSettings,
} from "@/features/settings/validation/settings.schema";

/**
 * The four settings groups (D50): where each is stored, what staff may type, what it falls back
 * to. The admin, the server actions and the public read all use this one list.
 */

export const SETTINGS_GROUPS = ["store", "recipients", "pause", "compliance"] as const;
export type SettingsGroupId = (typeof SETTINGS_GROUPS)[number];

export interface SettingsContentByGroup {
  store: StoreSettings;
  recipients: RecipientsSettings;
  pause: PauseSettings;
  compliance: ComplianceSettings;
}

interface GroupDefinition<I extends SettingsGroupId> {
  label: string;
  /** What staff may type. */
  inputSchema: z.ZodType;
  /** What is stored. */
  storedSchema: z.ZodType<SettingsContentByGroup[I]>;
  defaults: SettingsContentByGroup[I];
}

export const SETTINGS_DEFINITIONS: { [I in SettingsGroupId]: GroupDefinition<I> } = {
  store: {
    label: "Store details",
    inputSchema: storeSchema,
    storedSchema: storeSchema,
    defaults: { contact_email: "", phone: "", address: "", reply_time_note: "" },
  },
  recipients: {
    label: "Email recipients",
    inputSchema: recipientsSchema,
    storedSchema: recipientsSchema,
    // Empty means "use the Amplify value": the default list is never saved.
    defaults: { addresses: [] },
  },
  pause: {
    label: "Pause inquiries",
    inputSchema: pauseSchema,
    storedSchema: pauseSchema,
    defaults: { enabled: false, message: "", ends_at: "" },
  },
  compliance: {
    label: "Compliance",
    inputSchema: complianceInputSchema,
    storedSchema: complianceStoredSchema,
    defaults: {
      minimum_age: DEFAULT_MINIMUM_AGE,
      reminder_days: DEFAULT_REMINDER_DAYS,
      ack_version: DEFAULT_ACK_VERSION,
    },
  },
};

export function isSettingsGroup(value: unknown): value is SettingsGroupId {
  return typeof value === "string" && (SETTINGS_GROUPS as readonly string[]).includes(value);
}
