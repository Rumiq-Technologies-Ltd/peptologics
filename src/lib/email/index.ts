import "server-only";

import { env } from "@/lib/env";
import { sendSesEmail } from "@/lib/ses";

/**
 * Provider-neutral email transport (ADR-037).
 *
 * Amazon SES is the only provider. Credentials come from the Amplify app's IAM role; the
 * configuration set (bounce and complaint tracking) comes from `INQUIRY_SES_CONFIGURATION_SET`.
 * The adapter stays behind this function so a future provider change touches one file.
 */

export interface EmailMessage {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

export interface EmailSendResult {
  /** The provider's message id, stored on `notification_log`. */
  id: string;
}

export async function sendEmail(message: EmailMessage): Promise<EmailSendResult> {
  return sendSesEmail(message, env.INQUIRY_SES_CONFIGURATION_SET);
}

/** Splits the comma-separated recipient list from the environment. */
export function parseRecipients(value: string): string[] {
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}
