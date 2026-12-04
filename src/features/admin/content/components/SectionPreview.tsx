"use client";

import { Component, type ReactNode } from "react";

import { PageHero } from "@/components/layout/PageHero";
import { ComplianceStrip } from "@/components/layout/ComplianceStrip";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { LegalProse } from "@/components/layout/LegalProse";
import { LegalDocument } from "@/features/content/components/LegalDocument";
import {
  SECTIONS,
  type SectionContent,
  type SectionId,
} from "@/features/content/constants/registry";
import { HeroSection } from "@/features/home/components/HeroSection";

/**
 * Preview: the unsaved form values drawn with the same components the public pages use. Nothing is
 * read or stored. A section has a preview only where its public component already takes the text
 * as props; the others (the home steps, standards and questions, and the About text and side box)
 * are written inline in their pages, so they have none.
 */
type Renderer = (values: never) => ReactNode;

function shown<I extends SectionId>(render: (values: SectionContent<I>) => ReactNode): Renderer {
  return render as unknown as Renderer;
}

const intro = shown<"about/hero">((v) => (
  <PageHero eyebrow={v.eyebrow} title={v.title} lead={v.lead} />
));
const legal = shown<"legal-terms/page">((page) => (
  <LegalProse>
    <LegalDocument page={page} />
  </LegalProse>
));

/** The footer is the one public place the long compliance notice and the footer text appear. */
const FOOTER_DEFAULTS = SECTIONS["site/footer"].defaults;
const COMPLIANCE_DEFAULTS = SECTIONS["compliance/notices"].defaults;

const RENDERERS: Partial<Record<SectionId, Renderer>> = {
  "home/hero": shown<"home/hero">((v) => <HeroSection content={v} />),
  "about/hero": intro,
  "contact/intro": intro,
  "lab-testing/intro": intro,
  "site/shipping-promotion": shown<"site/shipping-promotion">((v) => (
    <ComplianceStrip promotion={v.text} />
  )),
  "site/footer": shown<"site/footer">((v) => (
    <SiteFooter text={v} complianceNotice={COMPLIANCE_DEFAULTS.long} />
  )),
  "compliance/notices": shown<"compliance/notices">((v) => (
    <SiteFooter text={FOOTER_DEFAULTS} complianceNotice={v.long} />
  )),
  "legal-privacy/page": legal,
  "legal-terms/page": legal,
  "legal-shipping/page": legal,
  "legal-research-use-only/page": legal,
};

/** Extra line under the preview's banner, where what is shown is only part of the section. */
const NOTES: Partial<Record<SectionId, string>> = {
  "compliance/notices":
    "Shows the long notice, as it appears in the footer. The short notice appears in share images and the page tag.",
  "site/footer":
    "The compliance notice in the footer is edited separately, so it is not part of this preview.",
};

export function hasPreview(id: SectionId): boolean {
  return id in RENDERERS;
}

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidUpdate(previous: { children: ReactNode }): void {
    if (this.state.failed && previous.children !== this.props.children) {
      this.setState({ failed: false });
    }
  }
  render(): ReactNode {
    return this.state.failed ? (
      <p className="text-ink-700 p-6 text-sm">
        The preview cannot be drawn while this text is incomplete. Finish the text and it appears.
      </p>
    ) : (
      this.props.children
    );
  }
}

export function SectionPreview({ id, values }: { id: SectionId; values: unknown }) {
  const render = RENDERERS[id];
  if (!render) return null;
  const note = NOTES[id];

  return (
    <section
      aria-label="Preview"
      className="border-ink-200 bg-card overflow-hidden rounded-xl border"
    >
      <div className="border-ink-200 bg-ink-50 text-ink-700 border-b px-4 py-2 text-sm">
        <p>
          <span className="font-medium">Preview.</span> Your text as you have typed it, not saved or
          published.
        </p>
        {note ? <p className="text-ink-600 mt-0.5 text-xs">{note}</p> : null}
      </div>
      {/* Scrollable, and inert inside so a link in the preview cannot take you away. */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Preview of the page"
        className="max-h-[32rem] overflow-auto"
      >
        {/* Always light: it shows the public page, which has no dark theme (`.admin-light` restores the light tokens). */}
        <div inert className="admin-light isolate">
          <PreviewBoundary>{render(values as never)}</PreviewBoundary>
        </div>
      </div>
    </section>
  );
}
