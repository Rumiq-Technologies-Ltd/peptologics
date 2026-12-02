import type { SectionEdit } from "@/features/admin/content/types";

/** What every content server action returns to the form. Plain data, safe for the browser. */
export type ContentActionResult =
  | { success: true; message: string; edit: SectionEdit }
  | {
      success: false;
      message: string;
      code: "VALIDATION_FAILED" | "VERSION_CONFLICT" | "NOT_FOUND" | "ERROR";
      fieldErrors?: Record<string, string[]>;
    };
