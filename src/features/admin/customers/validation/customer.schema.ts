import { z } from "zod";

import { sanitizeMultilineText, sanitizeText } from "@/lib/security/sanitize";

/** Longest staff note on a customer, in characters (the same as an order note). */
export const MAX_CUSTOMER_NOTES_LENGTH = 2000;
/** Most tags one customer can have. */
export const MAX_CUSTOMER_TAGS = 10;
/** Longest tag, in characters. */
export const MAX_TAG_LENGTH = 30;

const TAG_PATTERN = /^[a-z0-9][a-z0-9 _-]*$/;

/**
 * A tag: short, lower-case, letters, digits, spaces, dashes and underscores. Cleaned first so the
 * limit counts what is stored.
 */
export const tagSchema = z
  .string()
  .transform((value) => sanitizeText(value).toLowerCase().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(1, "A tag cannot be empty.")
      .max(MAX_TAG_LENGTH, `Keep each tag under ${MAX_TAG_LENGTH} characters.`)
      .regex(TAG_PATTERN, "Use letters, numbers, spaces, dashes and underscores in a tag."),
  );

export const tagsSchema = z
  .array(tagSchema)
  .max(MAX_CUSTOMER_TAGS, `A customer can have at most ${MAX_CUSTOMER_TAGS} tags.`)
  // Two tags that look the same once cleaned are one tag.
  .transform((tags) => [...new Set(tags)]);

/** The note text. An empty note is allowed: it clears the note. */
export const customerNotesSchema = z
  .string()
  .transform(sanitizeMultilineText)
  .pipe(
    z
      .string()
      .max(
        MAX_CUSTOMER_NOTES_LENGTH,
        `Keep the note under ${MAX_CUSTOMER_NOTES_LENGTH} characters.`,
      ),
  );
