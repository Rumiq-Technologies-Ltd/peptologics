import type { CompliancePreview, GroupEdit } from "@/features/admin/settings/types";

export type SettingsFailure = {
  success: false;
  message: string;
  code: "VALIDATION_FAILED" | "VERSION_CONFLICT" | "NOT_FOUND" | "ERROR";
  fieldErrors?: Record<string, string[]>;
};

/** What every Settings server action returns to its form. Plain data, safe for the browser. */
export type SettingsActionResult =
  { success: true; message: string; group: GroupEdit } | SettingsFailure;

export type CompliancePreviewResult =
  { success: true; preview: CompliancePreview } | SettingsFailure;
