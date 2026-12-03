import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

interface MetricCardProps {
  label: string;
  value: ReactNode;
  hint?: string;
  /** Makes the whole card a link. */
  href?: string;
  /** Amber, for a figure that needs attention (never red). */
  tone?: "default" | "attention";
}

export function MetricCard({ label, value, hint, href, tone = "default" }: MetricCardProps) {
  const classes = cn(
    "block rounded-xl border bg-white p-5 sm:p-6",
    tone === "attention" ? "border-amber-400 bg-amber-50" : "border-ink-200",
    href && "hover:border-brand-600 focus-visible:outline-brand-600 transition-colors",
  );
  const body = (
    <>
      <p className="admin-hint">{label}</p>
      <p className={cn("admin-kpi mt-2", tone === "attention" && "text-amber-950")}>{value}</p>
      {hint ? <p className="admin-hint mt-1">{hint}</p> : null}
    </>
  );

  return href ? (
    <Link href={href} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
