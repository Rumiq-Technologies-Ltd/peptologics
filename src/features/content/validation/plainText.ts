import { z } from "zod";

import { sanitizeText } from "@/lib/security/sanitize";

/**
 * Plain-text fields for staff-edited site copy (D46). Text is cleaned of control and invisible
 * characters, trimmed and collapsed to one line, then checked. There is no HTML and no Markdown:
 * `<` and `>` are refused outright, and React escapes the rest when it renders.
 */

const MARKUP_MESSAGE = "Use plain text only: remove the < and > characters.";

function bounded(label: string, max: number, min: number): z.ZodType<string, string> {
  return z
    .string()
    .transform(sanitizeText)
    .pipe(
      z
        .string()
        .min(min, `Enter the ${label}.`)
        .max(max, `The ${label} must be ${max} characters or fewer.`)
        .refine((value) => !/[<>]/.test(value), MARKUP_MESSAGE),
    );
}

/** Required text of at most `max` characters. */
export function plainText(label: string, max: number): z.ZodType<string, string> {
  return bounded(label, max, 1);
}

/** Text that may be left empty; an empty value is stored as absent. */
export function optionalPlainText(
  label: string,
  max: number,
): z.ZodType<string | undefined, string | undefined> {
  return z
    .string()
    .optional()
    .transform((value) => sanitizeText(value ?? "") || undefined)
    .pipe(
      z
        .string()
        .max(max, `The ${label} must be ${max} characters or fewer.`)
        .refine((value) => !/[<>]/.test(value), MARKUP_MESSAGE)
        .optional(),
    );
}
