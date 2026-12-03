/**
 * The values the site uses when nothing is saved in Settings (D50). The code is the default, so a
 * missing or unreadable setting can never blank a page or fail a build.
 */

/** Minimum age affirmed in the disclaimer gate. */
export const DEFAULT_MINIMUM_AGE = 21;

/** How long an accepted Research-Use-Only acknowledgement is remembered. */
export const DEFAULT_REMINDER_DAYS = 30;

/** The first acknowledgement version. Raised by one when the minimum age changes. */
export const DEFAULT_ACK_VERSION = 1;

export const MINIMUM_AGE_LIMITS = { min: 18, max: 99 } as const;
export const REMINDER_DAYS_LIMITS = { min: 1, max: 365 } as const;

export const MAX_RECIPIENTS = 5;
export const PHONE_MAX_LENGTH = 30;
export const ADDRESS_MAX_LENGTH = 200;
export const ADDRESS_MAX_LINES = 4;
export const REPLY_TIME_MAX_LENGTH = 120;
export const PAUSE_MESSAGE_MAX_LENGTH = 500;

/**
 * A read of settings on a customer's request waits this long. The first read is the longer one
 * because the first request after a deploy is a cold start (new connection, credentials).
 */
export const SETTINGS_READ_TIMEOUT_MS = 2500;

/** After a timeout the read is tried once more; the warm retry gets a shorter wait. */
export const SETTINGS_RETRY_TIMEOUT_MS = 1500;
// Worst case is 2500 + 1500 = 4 s, then the defaults apply.

/** A successful test email stays valid for saving the same list this long. */
export const RECIPIENT_TEST_VALID_MINUTES = 15;

/** Test emails allowed per hour. */
export const RECIPIENT_TEST_MAX_PER_HOUR = 5;
