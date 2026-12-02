import { z } from "zod";

import { ADMIN_ROLES } from "@/lib/admin/roles";

/** The longest email address the standard allows. */
const MAX_EMAIL_LENGTH = 254;

export const staffEmailSchema = z
  .string({ error: "Enter the person's email address." })
  .trim()
  .toLowerCase()
  .min(1, "Enter the person's email address.")
  .max(MAX_EMAIL_LENGTH, "That email address is too long.")
  // Control characters and spaces are never valid, and would let a value reach the email header.
  .regex(/^[^\s<>"',;:\\]+@[^\s<>"',;:\\@]+\.[^\s<>"',;:\\@]{2,}$/, "Enter a valid email address.")
  .pipe(z.email("Enter a valid email address."));

export const staffRoleSchema = z.enum(ADMIN_ROLES, { error: "Choose Owner or Editor." });

export const inviteStaffSchema = z.object({
  email: staffEmailSchema,
  role: staffRoleSchema,
});

export type InviteStaffInput = z.infer<typeof inviteStaffSchema>;

/** A Cognito username: opaque, but bounded and free of whitespace so it can never be abused. */
export const staffIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[^\s]+$/);
