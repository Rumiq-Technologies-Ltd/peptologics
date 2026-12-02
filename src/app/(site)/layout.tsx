import type { Metadata } from "next";

import { SiteDocument } from "@/components/layout/SiteDocument";
import { getContent } from "@/features/content/services/content.server";
import { env } from "@/lib/env";
import { buildSiteMetadata } from "@/lib/seo/siteMetadata";

import "../globals.css";

/**
 * One minute, as a literal. The footer, the shipping line and the compliance notices are read
 * from the content store on every public page (D46), so every page refreshes at this pace, as
 * the catalog pages already do (ADR-039). Pages that read request data stay dynamic.
 */
export const revalidate = 60;

/** Site-wide metadata. Only the compliance tag is editable; titles and descriptions stay in code. */
export async function generateMetadata(): Promise<Metadata> {
  const notices = await getContent("compliance/notices");
  return buildSiteMetadata(notices.short);
}

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return <SiteDocument appEnv={env.APP_ENV}>{children}</SiteDocument>;
}
