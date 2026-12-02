import type { ComplianceSettings } from "@/features/settings/validation/settings.schema";

/** Plain-language lines for a compliance change, used by the pop-up and by Activity. */
export function describeComplianceChange(
  from: Pick<ComplianceSettings, "minimum_age" | "reminder_days">,
  to: Pick<ComplianceSettings, "minimum_age" | "reminder_days">,
): string[] {
  const lines: string[] = [];
  if (from.minimum_age !== to.minimum_age) {
    lines.push(`Minimum age ${from.minimum_age} → ${to.minimum_age}`);
  }
  if (from.reminder_days !== to.reminder_days) {
    lines.push(`Research-use reminder ${from.reminder_days} → ${to.reminder_days} days`);
  }
  return lines;
}

/** True when `text` mentions `age` as a whole number ("at least 21 years", not "210"). */
export function mentionsAge(text: string, age: number): boolean {
  return new RegExp(`(?<![0-9])${age}(?![0-9])`).test(text);
}
