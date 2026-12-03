import {
  STATUS_DISPLAY,
  TONE_CLASSES,
  type StatusDisplay,
  type StatusDomain,
} from "../constants/statusTone";
import { cn } from "@/utils/cn";

type StatusBadgeProps = {
  [D in StatusDomain]: { domain: D; status: keyof (typeof STATUS_DISPLAY)[D] };
}[StatusDomain] & { className?: string };

/** A status as a dot plus its name, so meaning never rests on colour alone. */
export function StatusBadge({ domain, status, className }: StatusBadgeProps) {
  const display = (STATUS_DISPLAY[domain] as Record<string, StatusDisplay>)[status as string];
  const classes = TONE_CLASSES[display.tone];

  return (
    <span
      data-tone={display.tone}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-transparent px-2.5 py-1 text-xs leading-none font-medium whitespace-nowrap",
        classes.pill,
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", classes.dot)} />
      {display.label}
    </span>
  );
}
