import type { Metadata } from "next";
import { ROUTES } from "@/constants/routes";
import { LegalDocument } from "@/features/content/components/LegalDocument";
import { getContent } from "@/features/content/services/content.server";
import { SITE_NAME } from "@/constants/site";

/**
 * Terms of Use. Linked from the disclaimer gate, so it stays in
 * GATE_EXEMPT_ROUTES — a visitor must be able to read it before accepting it.
 *
 * TODO(legal): counsel review required before launch. Professional drafting, not
 * legal advice. Open question 9 in docs/decisions.md.
 */
export const metadata: Metadata = {
  title: "Terms of Use",
  description: `The terms governing use of ${SITE_NAME}.com and the supply of research compounds.`,
  alternates: { canonical: ROUTES.terms },
};

/**
 * Text comes from the content store (D46, Owner-only), with the text that ships in
 * `features/content/constants/defaults.legal.ts` as the fallback.
 */
export default async function TermsPage() {
  return <LegalDocument page={await getContent("legal-terms/page")} />;
}
