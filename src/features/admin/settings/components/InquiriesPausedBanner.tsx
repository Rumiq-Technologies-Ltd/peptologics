import Link from "next/link";
import { PauseCircleIcon } from "lucide-react";

import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import type { AdminRole } from "@/lib/admin/roles";
import type { PauseState } from "@/features/settings/utils/resolveSettings";

/** Shown at the top of every admin page while inquiries are paused (D50). */
export function InquiriesPausedBanner({ pause, role }: { pause: PauseState; role: AdminRole }) {
  if (!pause.active) return null;

  return (
    <div
      role="status"
      className="mb-6 flex items-start gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"
    >
      <PauseCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        <strong>Inquiries are paused.</strong> Visitors cannot send an inquiry or a contact message.{" "}
        {pause.endsAt ? (
          <>
            They switch back on by themselves at <LocalTime value={pause.endsAt} />.
          </>
        ) : (
          "They stay off until the pause is switched off."
        )}{" "}
        {role === "owner" ? (
          <Link href="/admin/settings" className="font-semibold underline underline-offset-2">
            Open Settings
          </Link>
        ) : null}
      </p>
    </div>
  );
}
