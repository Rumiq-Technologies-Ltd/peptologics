import { z } from "zod";

import {
  ADDRESS_MAX_LENGTH,
  ADDRESS_MAX_LINES,
  MAX_RECIPIENTS,
  MINIMUM_AGE_LIMITS,
  PAUSE_MESSAGE_MAX_LENGTH,
  PHONE_MAX_LENGTH,
  REMINDER_DAYS_LIMITS,
  REPLY_TIME_MAX_LENGTH,
} from "@/features/settings/constants/defaults";

/**
 * What staff may type into Settings (D50). The same schemas run in the browser and again on the
 * server. Values are plain text: no markup, no control characters.
 */

const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const PHONE_CHARACTERS = /^[0-9 +\-()]*$/;
const MARKUP = /[<>]/;

const plainText = (max: number, label: string) =>
  z
    .string()
    .max(max, `${label} can be at most ${max} characters.`)
    .refine((value) => !CONTROL_CHARACTERS.test(value), `${label} has characters we cannot use.`)
    .refine((value) => !MARKUP.test(value), `${label} cannot contain < or >.`);

const optionalEmail = z
  .string()
  .trim()
  .max(254, "That email address is too long.")
  .refine(
    (value) => value === "" || z.email().safeParse(value).success,
    "Enter a valid email address, or leave it empty.",
  );

export const storeSchema = z.object({
  contact_email: optionalEmail,
  phone: z
    .string()
    .trim()
    .max(PHONE_MAX_LENGTH, `The phone number can be at most ${PHONE_MAX_LENGTH} characters.`)
    .regex(PHONE_CHARACTERS, "Use digits, spaces, + - and ( ) only."),
  address: plainText(ADDRESS_MAX_LENGTH, "The address").refine(
    (value) => addressLines(value).length <= ADDRESS_MAX_LINES,
    `The address can have at most ${ADDRESS_MAX_LINES} lines.`,
  ),
  reply_time_note: plainText(REPLY_TIME_MAX_LENGTH, "The reply-time line"),
});

export const recipientsSchema = z.object({
  addresses: z
    .array(z.email("Enter valid email addresses, one per line."))
    .min(1, "Add at least one address.")
    .max(MAX_RECIPIENTS, `Add at most ${MAX_RECIPIENTS} addresses.`)
    .refine(
      (list) => new Set(list.map((address) => address.toLowerCase())).size === list.length,
      "Each address can be listed once.",
    ),
});

export const pauseSchema = z
  .object({
    enabled: z.boolean(),
    message: plainText(PAUSE_MESSAGE_MAX_LENGTH, "The message"),
    /** Empty means the pause stays on until switched off. Otherwise an ISO date-time. */
    ends_at: z
      .string()
      .refine(
        (value) => value === "" || !Number.isNaN(Date.parse(value)),
        "Enter a valid date and time.",
      ),
  })
  .superRefine((value, context) => {
    if (value.enabled && value.message.trim() === "") {
      context.addIssue({
        code: "custom",
        path: ["message"],
        message: "Write the message visitors will see while inquiries are paused.",
      });
    }
  });

export const complianceInputSchema = z.object({
  minimum_age: z
    .number("Enter a whole number.")
    .int("Enter a whole number.")
    .min(
      MINIMUM_AGE_LIMITS.min,
      `The minimum age must be ${MINIMUM_AGE_LIMITS.min} to ${MINIMUM_AGE_LIMITS.max}.`,
    )
    .max(
      MINIMUM_AGE_LIMITS.max,
      `The minimum age must be ${MINIMUM_AGE_LIMITS.min} to ${MINIMUM_AGE_LIMITS.max}.`,
    ),
  reminder_days: z
    .number("Enter a whole number.")
    .int("Enter a whole number.")
    .min(
      REMINDER_DAYS_LIMITS.min,
      `Days must be ${REMINDER_DAYS_LIMITS.min} to ${REMINDER_DAYS_LIMITS.max}.`,
    )
    .max(
      REMINDER_DAYS_LIMITS.max,
      `Days must be ${REMINDER_DAYS_LIMITS.min} to ${REMINDER_DAYS_LIMITS.max}.`,
    ),
});

/** Stored form: the staff's two values plus the system-managed acknowledgement version. */
export const complianceStoredSchema = complianceInputSchema.extend({
  ack_version: z.number().int().min(1),
});

export type StoreSettings = z.infer<typeof storeSchema>;
export type RecipientsSettings = z.infer<typeof recipientsSchema>;
export type PauseSettings = z.infer<typeof pauseSchema>;
export type ComplianceInput = z.infer<typeof complianceInputSchema>;
export type ComplianceSettings = z.infer<typeof complianceStoredSchema>;

/** Non-empty trimmed lines of an address. */
export function addressLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** The address as it is stored and shown: trimmed lines joined by a newline. */
export function normalizeAddress(value: string): string {
  return addressLines(value).join("\n");
}
