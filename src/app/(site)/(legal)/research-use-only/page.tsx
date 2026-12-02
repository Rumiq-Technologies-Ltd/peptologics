import type { Metadata } from "next";
import { ROUTES } from "@/constants/routes";
import { LegalDocument } from "@/features/content/components/LegalDocument";
import { getContent } from "@/features/content/services/content.server";

/**
 * The full Research-Use-Only policy. Linked from the disclaimer gate, so it must
 * remain in GATE_EXEMPT_ROUTES — a visitor has to be able to read this before
 * accepting it.
 *
 * TODO(legal): counsel review required before launch. This is professional,
 * claim-free drafting, not legal advice. Open question 9 in docs/decisions.md.
 */
export const metadata: Metadata = {
  title: "Research-Use-Only Policy",
  description:
    "All PeptoLogics products are supplied for in-vitro laboratory research use only, are not for human or animal consumption, and are not approved for therapeutic use.",
  alternates: { canonical: ROUTES.researchUseOnly },
};

/**
 * Text comes from the content store (D46, Owner-only), with the text that ships in
 * `features/content/constants/defaults.legal.ts` as the fallback.
 */
export default async function ResearchUseOnlyPage() {
  return <LegalDocument page={await getContent("legal-research-use-only/page")} />;
}
