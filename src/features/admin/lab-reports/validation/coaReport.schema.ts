import { z } from "zod";

import { COA_LABS } from "@/features/coa/constants/labs";
import {
  LAB_CODE_EXAMPLES,
  MAX_LOT_LENGTH,
  MAX_PREVIOUS_LABEL_LENGTH,
  MAX_PURITY_LENGTH,
  OTHER_LAB,
  claimsAccreditation,
  isCoaFileReference,
  isValidLabCode,
  isValidPurity,
  type ReportLab,
} from "@/features/admin/lab-reports/utils/coaRules";
import { mediaBaseUrl } from "@/lib/env.client";

/**
 * The one lab-report schema, used by the form in the browser and by the server action that saves it
 * (D42). Neither side trusts the other: the action parses again.
 *
 * The report code is kept exactly as typed apart from trimming spaces: a code is the lab's, and
 * "fixing" its case would make it a code the lab has never issued.
 */

export const ACCREDITATION_MESSAGE =
  "Remove any accreditation claim. Neither laboratory is accredited, so the site cannot say so.";

const LAB_CHOICES = ["axiom", "bioviridian", OTHER_LAB] as const satisfies readonly ReportLab[];

/** Optional text: blank becomes absent. */
function optionalText(max: number, tooLong: string) {
  return z
    .string()
    .trim()
    .max(max, tooLong)
    .refine((value) => !claimsAccreditation(value), ACCREDITATION_MESSAGE)
    .optional()
    .transform((value) => (value ? value : undefined));
}

const fileSchema = z
  .string()
  .trim()
  .max(500)
  .refine((value) => isCoaFileReference(value, mediaBaseUrl), "That file is not valid.")
  .optional()
  .transform((value) => (value ? value : undefined));

const purity = z
  .string()
  .trim()
  .max(MAX_PURITY_LENGTH, `Keep the purity under ${MAX_PURITY_LENGTH} characters.`)
  .refine(
    (value) => value === "" || isValidPurity(value),
    'Enter the purity as the lab states it, for example "99.88%".',
  )
  .refine((value) => !claimsAccreditation(value), ACCREDITATION_MESSAGE)
  .optional()
  .transform((value) => (value ? value : undefined));

const shape = z.object({
  labId: z.enum(LAB_CHOICES, { error: "Choose the laboratory." }),
  reportCode: z.string().trim().max(40, "That report code is too long.").optional(),
  lot: optionalText(MAX_LOT_LENGTH, `Keep the lot under ${MAX_LOT_LENGTH} characters.`),
  purity,
  file: fileSchema,
});

/** Cross-field rules shared by the add and edit forms. */
export const coaReportInputSchema = shape.superRefine((value, context) => {
  if (value.labId === OTHER_LAB) {
    if (value.reportCode) {
      context.addIssue({
        code: "custom",
        path: ["reportCode"],
        message: "A report from another company has no lab code. Leave this blank.",
      });
    }
    if (!value.file) {
      context.addIssue({
        code: "custom",
        path: ["file"],
        message: "Add the report's file: it has no lab record to link to.",
      });
    }
    return;
  }

  const code = value.reportCode ?? "";
  if (!code) {
    context.addIssue({ code: "custom", path: ["reportCode"], message: "Enter the report code." });
  } else if (!isValidLabCode(value.labId, code)) {
    context.addIssue({
      code: "custom",
      path: ["reportCode"],
      message: `${COA_LABS[value.labId].shortName} codes look like ${LAB_CODE_EXAMPLES[value.labId]}.`,
    });
  }

  if (!value.lot) {
    context.addIssue({ code: "custom", path: ["lot"], message: "Enter the lot." });
  }
  if (!value.purity) {
    context.addIssue({ code: "custom", path: ["purity"], message: "Enter the purity." });
  }
});

export type CoaReportInput = z.infer<typeof coaReportInputSchema>;

export const previousLabelSchema = z
  .string()
  .trim()
  .max(MAX_PREVIOUS_LABEL_LENGTH, `Keep the label under ${MAX_PREVIOUS_LABEL_LENGTH} characters.`)
  .refine((value) => !claimsAccreditation(value), ACCREDITATION_MESSAGE)
  .optional()
  .transform((value) => (value ? value : undefined));

/** Field errors in the shape the form shows, keyed by field name. */
export function toFieldErrors(error: z.ZodError): Record<string, string[]> {
  const errors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    (errors[key] ??= []).push(issue.message);
  }

  return errors;
}
