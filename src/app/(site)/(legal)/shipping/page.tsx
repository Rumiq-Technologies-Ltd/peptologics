import type { Metadata } from "next";
import { ROUTES } from "@/constants/routes";
import { LegalDocument } from "@/features/content/components/LegalDocument";
import { getContent } from "@/features/content/services/content.server";
import { SITE_NAME } from "@/constants/site";

/**
 * Shipping & Payment.
 *
 * Deliberately describes the *process* rather than quoting timescales, costs, or a
 * returns window, because none of those have been supplied. Inventing them would
 * create commitments the client has not agreed to.
 *
 * TODO(client): shipping cost and timescales, accepted payment methods, and a
 * returns window. Open questions 18 in docs/decisions.md. Each gap is marked below.
 */
export const metadata: Metadata = {
  title: "Shipping & Payment",
  description: `How orders are quoted, paid for, packed and dispatched by ${SITE_NAME}.`,
  alternates: { canonical: ROUTES.shipping },
};

/**
 * Text comes from the content store (D46, Owner-only), with the text that ships in
 * `features/content/constants/defaults.legal.ts` as the fallback.
 */
export default async function ShippingPage() {
  return <LegalDocument page={await getContent("legal-shipping/page")} />;
}
