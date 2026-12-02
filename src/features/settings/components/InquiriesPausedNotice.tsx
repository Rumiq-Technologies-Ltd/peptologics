import Link from "next/link";
import { PauseCircleIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";

/**
 * What a visitor sees in place of the inquiry or contact form while inquiries are paused (D50).
 * The owner's own message, in a calm state of its own, not a generic error. Browsing carries on.
 */
export function InquiriesPausedNotice({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="border-brand-200 bg-brand-50 rounded-xl border p-6"
      data-testid="inquiries-paused"
    >
      <PauseCircleIcon className="text-brand-800 size-6" aria-hidden="true" />
      <h2 className="text-ink-950 mt-3 text-lg font-semibold">Inquiries are paused for now</h2>
      <p className="text-ink-700 mt-2 whitespace-pre-line">{message}</p>
      <p className="text-ink-600 mt-3 text-sm">
        You can still browse the catalog and keep your list. Nothing has been sent.
      </p>
      <Button asChild variant="outline" className="mt-5">
        <Link href={ROUTES.products}>Browse products</Link>
      </Button>
    </div>
  );
}
