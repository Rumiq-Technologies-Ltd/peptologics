import { cn } from "@/utils/cn";
import { MetricCard } from "@/features/admin/components/MetricCard";
import { buildOrdersHref } from "@/features/admin/orders/utils/orderList";
import { NEW_ORDER_COUNT_MONTHS } from "@/features/admin/orders/utils/orderMonths";
import type { PauseState } from "@/features/settings/utils/resolveSettings";
import type { AdminRole } from "@/lib/admin/roles";

/** The period the email-problem figure counts (2 months), as the nearest period the list offers. */
const EMAIL_PROBLEM_LIST_MONTHS = 3;

const UNAVAILABLE = "This figure is unavailable right now.";

interface NeedsAttentionProps {
  role: AdminRole;
  /** Orders still marked new, last 12 months. Null when the read failed. */
  waitingForReply: number | null;
  /** Orders with an email problem, last 2 months. Null when the read failed. */
  emailProblems: number | null;
  /** Owner only. Null when the read failed or for an Editor. */
  withoutLabReport: number | null;
  pause: PauseState;
}

function figure(value: number | null): number | string {
  return value === null ? "—" : value;
}

/** Amber only when there is something to do; an unavailable figure stays calm. */
function toneFor(value: number | null): "attention" | "default" {
  return value !== null && value > 0 ? "attention" : "default";
}

/** The "what needs me now?" cards. The server decides which exist for the role. */
export function NeedsAttention({
  role,
  waitingForReply,
  emailProblems,
  withoutLabReport,
  pause,
}: NeedsAttentionProps) {
  const isOwner = role === "owner";
  // One row from `lg`: three cards, or four while the paused card shows. An Editor has two.
  const cards = 2 + (isOwner ? 1 : 0) + (pause.active ? 1 : 0);

  return (
    <section aria-labelledby="needs-attention" className="space-y-3">
      <h2 id="needs-attention" className="admin-section-title">
        Needs attention
      </h2>
      <div
        className={cn(
          "grid gap-4 sm:grid-cols-2",
          cards === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
        )}
      >
        <MetricCard
          label="Waiting for a reply"
          value={figure(waitingForReply)}
          hint={waitingForReply === null ? UNAVAILABLE : "still marked new (last 12 months)"}
          href={buildOrdersHref({
            status: "new",
            search: "",
            showHidden: false,
            months: NEW_ORDER_COUNT_MONTHS,
          })}
          tone={toneFor(waitingForReply)}
        />
        <MetricCard
          label="Email problems"
          value={figure(emailProblems)}
          hint={emailProblems === null ? UNAVAILABLE : "orders in the last 2 months"}
          href={buildOrdersHref({
            status: "all",
            search: "",
            showHidden: false,
            months: EMAIL_PROBLEM_LIST_MONTHS,
          })}
          tone={toneFor(emailProblems)}
        />
        {isOwner ? (
          <MetricCard
            label="Products without a lab report"
            value={figure(withoutLabReport)}
            hint={withoutLabReport === null ? UNAVAILABLE : "active products"}
            href="/admin/lab-reports?filter=none"
            tone={toneFor(withoutLabReport)}
          />
        ) : null}
        {pause.active ? (
          <MetricCard
            label="Inquiries paused"
            value="Paused"
            hint={
              isOwner
                ? "Visitors cannot send inquiries. Open Settings to switch them back on."
                : "Visitors cannot send inquiries. Ask the Owner to switch them back on."
            }
            href={isOwner ? "/admin/settings/inquiries" : undefined}
            tone="attention"
          />
        ) : null}
      </div>
    </section>
  );
}
