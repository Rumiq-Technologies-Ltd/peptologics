import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/utils/cn";

const alertVariants = cva("flex items-start gap-2 rounded-md border p-3 text-sm", {
  variants: {
    tone: {
      info: "border-brand-200 bg-info-bg text-brand-900",
      success: "border-success/30 bg-success-bg text-ink-950",
      warning: "border-amber-400 bg-amber-50 text-amber-950",
      danger: "border-danger/30 bg-danger-bg text-ink-950",
    },
  },
  defaultVariants: { tone: "info" },
});

/** An inline message. `warning` is amber: attention, not error. Red is for danger only. */
function Alert({
  className,
  tone,
  role = "status",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role={role}
      className={cn(alertVariants({ tone }), className)}
      {...props}
    />
  );
}

export { Alert, alertVariants };
