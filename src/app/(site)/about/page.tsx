import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { ShieldCheckIcon } from "lucide-react";

import { PageHero } from "@/components/layout/PageHero";
import { Section } from "@/components/layout/Section";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { SITE_NAME } from "@/constants/site";
import { getContent } from "@/features/content/services/content.server";

export const metadata: Metadata = {
  title: "About",
  description: `${SITE_NAME} supplies lyophilized research peptides to research institutions, contract research organisations, and qualified independent researchers. For laboratory research use only.`,
  alternates: { canonical: ROUTES.about },
};

export default async function AboutPage() {
  const [hero, main, aside] = await Promise.all([
    getContent("about/hero"),
    getContent("about/main"),
    getContent("about/aside"),
  ]);

  return (
    <>
      <PageHero eyebrow={hero.eyebrow} title={hero.title} lead={hero.lead} />

      <Section surface="muted" reveal aria-labelledby="supply-heading">
        <div className="grid gap-12 lg:grid-cols-[7fr_5fr] lg:gap-16">
          <div>
            {main.groups.map((group, groupIndex) => (
              <Fragment key={groupIndex}>
                <h2
                  id={groupIndex === 0 ? "supply-heading" : undefined}
                  className={
                    groupIndex === 0
                      ? "text-h2 text-ink-950 font-bold"
                      : "text-h2 text-ink-950 mt-12 font-bold"
                  }
                >
                  {group.heading}
                </h2>
                {group.paragraphs.map((text, index) => (
                  <p key={index} className="text-ink-700 mt-4">
                    {text}
                  </p>
                ))}
              </Fragment>
            ))}
          </div>

          {/*
            `self-start`, not a height. A grid item defaults to `align-items: stretch`,
            so this box was growing to match the left column's full height and ending
            in a long empty tail below the link. Aligning to the start makes it exactly
            as tall as its own content — same fix as the lab-testing page's asides.
          */}
          <aside className="border-brand-200 bg-brand-50 self-start rounded-xl border p-6">
            <ShieldCheckIcon className="text-brand-800 size-6" aria-hidden="true" />
            <h2 className="text-h3 text-ink-950 mt-3 font-semibold">{aside.heading}</h2>
            {aside.paragraphs.map((text, index) => (
              <p key={index} className="text-ink-700 mt-3 text-sm">
                {text}
              </p>
            ))}
            <Link
              href={ROUTES.researchUseOnly}
              className="text-brand-600 mt-4 inline-flex text-sm font-medium underline underline-offset-2"
            >
              Read our Research-Use-Only Policy
            </Link>
          </aside>
        </div>
      </Section>

      <Section reveal>
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-h2 text-ink-950 font-bold">Have a question first?</h2>
          <p className="text-ink-600 mt-4">
            Ask before you order. A representative would rather answer a question up front than
            resolve a problem afterwards.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href={ROUTES.products}>Browse products</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={ROUTES.contact}>Contact us</Link>
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}
