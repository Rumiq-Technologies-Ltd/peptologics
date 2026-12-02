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

/** A read of settings on a customer's request waits this long, then the defaults apply. */
export const SETTINGS_READ_TIMEOUT_MS = 1500;

/** A successful test email stays valid for saving the same list this long. */
export const RECIPIENT_TEST_VALID_MINUTES = 15;

/** Test emails allowed per hour. */
export const RECIPIENT_TEST_MAX_PER_HOUR = 5;
