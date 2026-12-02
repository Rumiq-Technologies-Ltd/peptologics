import type { Metadata } from "next";
import { ShieldCheckIcon } from "lucide-react";

import { Section } from "@/components/layout/Section";
import { ROUTES } from "@/constants/routes";
import { getPublicDiscounts } from "@/features/discounts/services/discount.server";
import { getContent } from "@/features/content/services/content.server";
import { InquiriesPausedNotice } from "@/features/settings/components/InquiriesPausedNotice";
import { getPublicSettings } from "@/features/settings/services/settings.server";
import { InquiryForm } from "@/features/inquiry/components/InquiryForm";
import { InquirySummary } from "@/features/inquiry/components/InquirySummary";
import { getContainer } from "@/services/container";

/**
 * The inquiry form page.
 *
 * A Server Component that reads the active catalog and passes it to both client
 * leaves. The persisted list holds product IDs only, so this read is what resolves it
 * — and it means the prices on screen are the same ones the server will price the
 * order from moments later (ADR-020).
 *
 * No route-level `loading.tsx`: the page is prerendered, so nothing server-side is
 * waited on, and a fallback on a prerendered route is never replaced (ADR-017). The
 * one genuine wait is reading `localStorage`, which the summary covers itself.
 */

/**
 * One minute, as a literal (see ../products/page.tsx). On Amplify CloudFront keeps this page for
 * this long and nothing purges it after an admin save, so this is also the longest an edited
 * price can take to show here (ADR-039).
 */
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Request a Quotation",
  description:
    "Send your inquiry list to PeptoLogics and a representative will confirm availability, lot documentation and final pricing. No payment is taken on this website.",
  alternates: { canonical: ROUTES.inquiry },
  // A per-visitor working surface with nothing to index, and a crawler carries no
  // inquiry list to fill it with.
  robots: { index: false, follow: true },
};

export default async function InquiryPage() {
  const [result, notices, discounts, settings] = await Promise.all([
    getContainer().products.listActive(),
    getContent("compliance/notices"),
    getPublicDiscounts(),
    getPublicSettings(),
  ]);

  // Thrown rather than rendered, for the reason given on the catalog page: a rendered failure
  // would be cached for the hour and replace the last good form.
  if (!result.success) {
    throw new Error(result.message);
  }

  return (
    <Section>
      <p className="text-eyebrow text-brand-800 uppercase">Step 2 of 2</p>
      <div className="brand-rule mt-3 h-0.5 w-24" aria-hidden="true" />

      <h1 className="text-display text-ink-950 mt-6 font-bold">Request a quotation</h1>

      <p className="text-lead text-ink-600 mt-5 max-w-2xl">
        Tell us where to reach you. A representative confirms availability, lot documentation and
        final pricing — no payment is taken on this website.
        {settings.replyTimeNote ? ` ${settings.replyTimeNote}` : ""}
      </p>

      <div className="mt-12 grid gap-10 lg:grid-cols-[7fr_4fr] lg:gap-12">
        <div className="border-ink-200 shadow-panel rounded-xl border bg-white p-5 sm:p-8">
          {settings.pause.active ? (
            <InquiriesPausedNotice message={settings.pause.message} />
          ) : (
            <InquiryForm catalog={result.data} />
          )}
        </div>

        <div className="flex flex-col gap-6">
          <InquirySummary
            catalog={result.data}
            automatic={discounts.automatic}
            generatedAt={discounts.generatedAt}
          />

          <div className="border-brand-200 bg-brand-50 rounded-xl border p-5">
            <ShieldCheckIcon className="text-brand-800 size-5" aria-hidden="true" />
            <p className="text-ink-950 mt-2 text-sm font-semibold">Research use only</p>
            <p className="text-ink-700 mt-2 text-sm">{notices.long}</p>
          </div>
        </div>
      </div>
    </Section>
  );
}
