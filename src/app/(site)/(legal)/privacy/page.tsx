import type { Metadata } from "next";
import { ROUTES } from "@/constants/routes";
import { LegalDocument } from "@/features/content/components/LegalDocument";
import { getContent } from "@/features/content/services/content.server";
import { SITE_NAME } from "@/constants/site";

/**
 * Privacy Policy. Linked from the disclaimer gate, so it stays in
 * GATE_EXEMPT_ROUTES.
 *
 * TODO(legal): counsel review required. Two client decisions are still open and
 * marked inline: the retention period and whether analytics will be installed.
 * Open questions 14 and 16 in docs/decisions.md.
 */
export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${SITE_NAME} collects, uses, and protects the information you provide with an inquiry.`,
  alternates: { canonical: ROUTES.privacy },
};

/**
 * Text comes from the content store (D46, Owner-only), with the text that ships in
 * `features/content/constants/defaults.legal.ts` as the fallback.
 */
export default async function PrivacyPage() {
  return <LegalDocument page={await getContent("legal-privacy/page")} />;
}
