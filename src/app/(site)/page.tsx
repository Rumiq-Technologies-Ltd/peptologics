import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FileCheck2Icon, ListChecksIcon, PackageCheckIcon, SendIcon } from "lucide-react";
import { Section } from "@/components/layout/Section";
import { JsonLd } from "@/components/shared/JsonLd";
import { Button } from "@/components/ui/button";
import { HexFrame } from "@/components/ui/HexFrame";
import { ProductRowControls } from "@/features/cart/components/ProductRowControls";
import { HeroSection } from "@/features/home/components/HeroSection";
import { TrustMarquee } from "@/features/home/components/TrustMarquee";
import { ProductCard } from "@/features/products/components/ProductCard";
import { ROUTES } from "@/constants/routes";
import { SITE_NAME, SITE_TAGLINE } from "@/constants/site";
import { getContent } from "@/features/content/services/content.server";
import { buildFaqSchema } from "@/lib/seo/structuredData";
import { getPublicDiscounts } from "@/features/discounts/services/discount.server";
import { productBadge } from "@/features/discounts/utils/evaluate";
import { formatCurrency } from "@/utils/formatCurrency";
import { getContainer } from "@/services/container";

/**
 * One minute, as a literal (see products/page.tsx). On Amplify CloudFront keeps this page for this
 * long and nothing purges it after an admin save, so this is also the longest an edit can take to
 * show here (ADR-039).
 */
export const revalidate = 60;

export const metadata: Metadata = {
  // `absolute` so home reads as the brand rather than being run through the
  // "%s | PeptoLogics" template defined in the root layout.
  title: { absolute: `${SITE_NAME} — ${SITE_TAGLINE}` },
  alternates: { canonical: ROUTES.home },
};

/** One icon per step position; the layout has exactly four steps. */
const STEP_ICONS = [ListChecksIcon, SendIcon, FileCheck2Icon, PackageCheckIcon] as const;

export default async function HomePage() {
  const [featured, hero, steps, standards, faq, discounts] = await Promise.all([
    getContainer().products.listFeatured(),
    getContent("home/hero"),
    getContent("home/steps"),
    getContent("home/standards"),
    getContent("home/faq"),
    getPublicDiscounts(),
  ]);

  // Thrown rather than replaced with an empty list. An empty featured strip would be cached
  // for the hour, and the last good home page would be lost (Next's ISR guide).
  if (!featured.success) {
    throw new Error(featured.message);
  }

  const products = featured.data;

  return (
    <>
      {/*
        FAQPage built from the same array the section below renders, so the markup
        cannot describe an answer the page does not show — the mismatch Google's
        structured-data policy treats as spam.
      */}
      <JsonLd schema={buildFaqSchema(faq.items)} />

      <HeroSection content={hero} />

      {/* ---------------------------------------------------------- Trust bar */}
      {/*
        `bleed` rather than a Container: a row of cards that steps sideways has to run to
        both edges of the viewport, and stopping it at the content gutter would make it
        read as a clipped list rather than a continuous one.

        The band does not reveal, and the signals no longer carry the per-item
        `data-reveal` stagger the static grid used — an item that fades in while it is also
        moving sideways reads as a glitch. The row's own motion replaces it.
      */}
      <Section surface="muted" compact bleed aria-labelledby="trust-heading">
        <h2 id="trust-heading" className="sr-only">
          How we supply
        </h2>

        <TrustMarquee />
      </Section>

      {/* -------------------------------------------------- Featured products */}
      {products.length > 0 ? (
        <Section reveal aria-labelledby="catalog-heading">
          <p className="text-eyebrow text-brand-800 uppercase">Catalog</p>
          <h2 id="catalog-heading" className="text-h2 text-ink-950 mt-3 font-bold">
            Frequently requested compounds
          </h2>
          <p className="text-ink-600 mt-3 max-w-2xl">
            Indicative list pricing with cost per milligram, so value is comparable across vial
            sizes.
          </p>

          {/*
            Cards here, rows on the catalog. This is the discovery surface — a visitor
            who has decided nothing yet is served by seeing what the product is, where
            a table of figures gives them nothing to compare against.

            Each card carries its own Add control, and that is the point of the change
            rather than a detail of it: reaching an inquiry from this page used to mean
            card, product page, add, review. It now means add, review. One navigation
            removed from the shortest path on the site.
          */}
          {/*
            The strip shows at most FEATURED_PRODUCT_LIMIT (3) products, which fills one
            row of the three-column grid exactly, so no card is left alone on a second
            row. The service enforces the cap, so flagging more products as featured
            does not grow the strip. Below `lg` the grid is two across and a third card
            wraps; that is accepted for a three-card strip.
          */}
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                badge={productBadge(product, discounts.automatic, formatCurrency)}
                /*
                  No `preload` on any of these, deliberately. They sit well below the
                  fold — the LCP element on this page is the hero heading, and the hero
                  also lazy-loads a WebGL canvas. Preloading a card image here does not
                  make it arrive sooner than the visitor scrolls to it; it just competes
                  with the two things above it that do matter.
                */
                controls={
                  <ProductRowControls
                    productId={product.id}
                    productName={product.name}
                    layout="card"
                  />
                }
              />
            ))}
          </ul>

          <div className="mt-8 flex justify-center">
            <Button asChild variant="outline">
              <Link href={ROUTES.products}>View all products</Link>
            </Button>
          </div>
        </Section>
      ) : null}

      {/* ------------------------------------------------------- How it works */}
      <Section surface="muted" reveal aria-labelledby="process-heading">
        <p className="text-eyebrow text-brand-800 uppercase">Process</p>
        <h2 id="process-heading" className="text-h2 text-ink-950 mt-3 font-bold">
          {steps.heading}
        </h2>

        <div className="relative mt-10">
          {/*
            The connector between the four steps. It is drawn left to right as the section
            arrives (`.process-rail` in globals.css), and only from `lg`, where the steps sit in
            one row. Each hexagon sits at the left edge of its column and is 2.5rem wide, so its
            centre is 1.25rem in from that edge. The rail therefore starts 1.25rem from the left
            and ends at the last hexagon's centre, which is a column (a quarter of the width, less
            the 2rem gaps) less 1.25rem from the right edge.
          */}
          <div
            aria-hidden="true"
            className="process-rail bg-brand-200 absolute top-5 right-[calc(25%_-_2.75rem)] left-5 hidden h-px lg:block"
          />

          <ol className="relative grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            {steps.steps.map((step, index) => {
              const StepIcon = STEP_ICONS[index] ?? ListChecksIcon;
              return (
                <li
                  key={step.title}
                  data-reveal
                  style={{ "--reveal-index": index } as CSSProperties}
                >
                  {/* Filled with the band's own colour, so the connector passes behind the node. */}
                  <HexFrame className="bg-ink-50">
                    <StepIcon className="size-5" aria-hidden="true" />
                  </HexFrame>
                  <p className="text-eyebrow text-brand-800 mt-4 uppercase">Step {index + 1}</p>
                  <h3 className="text-ink-950 mt-2 font-semibold">{step.title}</h3>
                  <p className="text-ink-600 mt-2 text-sm">{step.detail}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </Section>

      {/* ----------------------------------------- Analytical standards (dark) */}
      <Section surface="dark" lattice reveal aria-labelledby="standards-heading">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
          <div>
            <p className="text-eyebrow text-brand-300 uppercase">Analytical standards</p>
            <h2 id="standards-heading" className="text-h2 mt-3 max-w-3xl font-bold text-white">
              {standards.heading}
            </h2>

            <p className="text-ink-300 mt-5 max-w-2xl">{standards.lead}</p>

            {/*
          Non-numeric deliberately: these state what is done, not what result is
          guaranteed. Measured purity appears beside each published report, as the
          laboratory states it.
        */}
            <dl className="mt-10 grid gap-6 sm:grid-cols-3">
              {standards.stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-white/15 bg-white/[0.06] p-5"
                >
                  <dt className="text-h3 font-mono font-semibold text-white">{stat.figure}</dt>
                  <dd className="text-ink-300 mt-1 text-sm">{stat.label}</dd>
                </div>
              ))}
            </dl>

            <Button asChild variant="secondary" className="mt-8">
              <Link href={ROUTES.labTesting}>{standards.buttonLabel}</Link>
            </Button>
          </div>

          {/*
          A real, published certificate, not an illustration: the document the sentence above
          describes. Tilted for the card, straightened on hover, and the tilt is static, so it
          moves nothing for reduced-motion users.
        */}
          <figure className="mx-auto w-full max-w-xs lg:max-w-none">
            <Image
              src={standards.imageUrl}
              alt={standards.imageAlt}
              width={standards.imageWidth}
              height={standards.imageHeight}
              sizes="(min-width: 1024px) 20rem, 18rem"
              className="shadow-overlay -rotate-2 rounded-md ring-1 ring-white/15 hover:rotate-0 motion-safe:transition-transform motion-safe:duration-500"
            />
            <figcaption className="text-ink-300 mt-3 text-xs">{standards.imageCaption}</figcaption>
          </figure>
        </div>
      </Section>

      {/* ---------------------------------------------------------------- FAQ */}
      <Section reveal aria-labelledby="faq-heading">
        <p className="text-eyebrow text-brand-800 uppercase">Questions</p>
        <h2 id="faq-heading" className="text-h2 text-ink-950 mt-3 font-bold">
          Frequently asked questions
        </h2>

        {/*
          Native <details> sharing a `name`, so only one opens at a time. Zero
          JavaScript, keyboard accessible for free, and it keeps this section a
          Server Component — an Accordion component would not.
        */}
        <div className="divide-ink-200 border-ink-200 mt-8 max-w-3xl divide-y border-y">
          {faq.items.map((item) => (
            <details key={item.question} name="faq" className="group py-4">
              <summary className="text-ink-950 flex cursor-pointer items-center justify-between gap-4 font-medium marker:content-none">
                <h3 className="text-base">{item.question}</h3>
                <span
                  className="text-brand-800 shrink-0 font-mono text-lg transition-transform group-open:rotate-45"
                  aria-hidden="true"
                >
                  +
                </span>
              </summary>
              <p className="text-ink-600 mt-3 max-w-prose text-sm">{item.answer}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* ---------------------------------------------------------- Final CTA */}
      <Section surface="muted" reveal>
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-h2 text-ink-950 font-bold">Ready to request a quotation?</h2>
          <p className="text-ink-600 mt-4">
            Build your list, send it over, and a representative will confirm availability, lot
            documentation and final pricing.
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
