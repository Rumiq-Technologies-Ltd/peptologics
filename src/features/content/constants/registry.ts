import type { z } from "zod";

import { DEFAULT_MINIMUM_AGE } from "@/features/settings/constants/defaults";

import {
  aboutAsideSchema,
  aboutMainSchema,
  complianceNoticesSchema,
  footerSchema,
  homeFaqSchema,
  homeHeroSchema,
  homeStandardsSchema,
  homeStepsSchema,
  legalPageSchema,
  pageIntroSchema,
  shippingPromotionSchema,
} from "@/features/content/validation/sections.schema";

import {
  ABOUT_ASIDE_DEFAULT,
  ABOUT_HERO_DEFAULT,
  ABOUT_MAIN_DEFAULT,
  COMPLIANCE_DEFAULT,
  CONTACT_INTRO_DEFAULT,
  FOOTER_DEFAULT,
  LAB_TESTING_INTRO_DEFAULT,
  SHIPPING_PROMOTION_DEFAULT,
} from "./defaults.pages";
import {
  HOME_FAQ_DEFAULT,
  HOME_HERO_DEFAULT,
  HOME_STANDARDS_DEFAULT,
  HOME_STEPS_DEFAULT,
} from "./defaults.home";
import {
  PRIVACY_DEFAULT,
  RESEARCH_USE_ONLY_DEFAULT,
  SHIPPING_DEFAULT,
  TERMS_DEFAULT,
  buildResearchUseOnlyDefault,
  buildTermsDefault,
} from "./defaults.legal";

/**
 * Every editable section of the site (D46): where it lives, who may edit it, its schema, the text
 * that ships in the code, and the pages to refresh after a save. The admin, the server actions and
 * the public pages all read this one list.
 *
 * Nothing else is editable. Adding a section means adding it here, then rendering it.
 */

export type ContentAccess = "editor" | "owner";

/** What a save refreshes: given pages, or everything under the public layout. */
export type RefreshTarget = { paths: readonly string[] } | "site";

/** Values from Settings that some shipped text follows (D50). */
export interface ContentContext {
  minimumAge: number;
}

export const DEFAULT_CONTENT_CONTEXT: ContentContext = { minimumAge: DEFAULT_MINIMUM_AGE };

export interface SectionDefinition<S extends z.ZodType = z.ZodType> {
  page: string;
  section: string;
  /** The label staff see. */
  label: string;
  description: string;
  access: ContentAccess;
  schema: S;
  defaults: z.output<S>;
  /** Shipped text that follows a setting (the minimum age). Absent for fixed text. */
  defaultsFor?: (context: ContentContext) => z.output<S>;
  refresh: RefreshTarget;
}

function define<S extends z.ZodType>(definition: SectionDefinition<S>): SectionDefinition<S> {
  return definition;
}

const owner = "owner" as const;
const editor = "editor" as const;

export const SECTIONS = {
  "home/hero": define({
    page: "home",
    section: "hero",
    label: "Top of the page",
    description: "The headline, intro paragraph, button labels and the note under them.",
    access: editor,
    schema: homeHeroSchema,
    defaults: HOME_HERO_DEFAULT,
    refresh: { paths: ["/"] },
  }),
  "home/steps": define({
    page: "home",
    section: "steps",
    label: "How it works",
    description: "The heading and the four steps. The number of steps is fixed by the layout.",
    access: editor,
    schema: homeStepsSchema,
    defaults: HOME_STEPS_DEFAULT,
    refresh: { paths: ["/"] },
  }),
  "home/standards": define({
    page: "home",
    section: "standards",
    label: "Analytical standards",
    description: "The dark block with the three figures and the certificate picture.",
    access: editor,
    schema: homeStandardsSchema,
    defaults: HOME_STANDARDS_DEFAULT,
    refresh: { paths: ["/"] },
  }),
  "home/faq": define({
    page: "home",
    section: "faq",
    label: "Frequently asked questions",
    description: "The questions and answers. Google's FAQ data is built from the same list.",
    access: editor,
    schema: homeFaqSchema,
    defaults: HOME_FAQ_DEFAULT,
    refresh: { paths: ["/"] },
  }),
  "about/hero": define({
    page: "about",
    section: "hero",
    label: "Top of the page",
    description: "The small heading, title and intro paragraph.",
    access: editor,
    schema: pageIntroSchema,
    defaults: ABOUT_HERO_DEFAULT,
    refresh: { paths: ["/about"] },
  }),
  "about/main": define({
    page: "about",
    section: "main",
    label: "Main text",
    description: "The headed groups of paragraphs.",
    access: editor,
    schema: aboutMainSchema,
    defaults: ABOUT_MAIN_DEFAULT,
    refresh: { paths: ["/about"] },
  }),
  "about/aside": define({
    page: "about",
    section: "aside",
    label: "Side box",
    description: "The box beside the main text.",
    access: editor,
    schema: aboutAsideSchema,
    defaults: ABOUT_ASIDE_DEFAULT,
    refresh: { paths: ["/about"] },
  }),
  "contact/intro": define({
    page: "contact",
    section: "intro",
    label: "Top of the page",
    description: "The small heading, title and intro paragraph.",
    access: editor,
    schema: pageIntroSchema,
    defaults: CONTACT_INTRO_DEFAULT,
    refresh: { paths: ["/contact"] },
  }),
  "lab-testing/intro": define({
    page: "lab-testing",
    section: "intro",
    label: "Top of the page",
    description: "The small heading, title and intro paragraph.",
    access: editor,
    schema: pageIntroSchema,
    defaults: LAB_TESTING_INTRO_DEFAULT,
    refresh: { paths: ["/lab-testing"] },
  }),
  "site/shipping-promotion": define({
    page: "site",
    section: "shipping-promotion",
    label: "Shipping offer line",
    description: "The moving line at the very top of every page.",
    access: editor,
    schema: shippingPromotionSchema,
    defaults: SHIPPING_PROMOTION_DEFAULT,
    refresh: "site",
  }),
  "site/footer": define({
    page: "site",
    section: "footer",
    label: "Footer text",
    description: "The description and the legal line in the footer of every page.",
    access: editor,
    schema: footerSchema,
    defaults: FOOTER_DEFAULT,
    refresh: "site",
  }),
  "legal-privacy/page": define({
    page: "legal-privacy",
    section: "page",
    label: "Privacy Policy",
    description: "The whole page.",
    access: owner,
    schema: legalPageSchema,
    defaults: PRIVACY_DEFAULT,
    refresh: { paths: ["/privacy"] },
  }),
  "legal-terms/page": define({
    page: "legal-terms",
    section: "page",
    label: "Terms of Use",
    description: "The whole page.",
    access: owner,
    schema: legalPageSchema,
    defaults: TERMS_DEFAULT,
    defaultsFor: ({ minimumAge }) => buildTermsDefault(minimumAge),
    refresh: { paths: ["/terms"] },
  }),
  "legal-shipping/page": define({
    page: "legal-shipping",
    section: "page",
    label: "Shipping & Payment",
    description: "The whole page.",
    access: owner,
    schema: legalPageSchema,
    defaults: SHIPPING_DEFAULT,
    refresh: { paths: ["/shipping"] },
  }),
  "legal-research-use-only/page": define({
    page: "legal-research-use-only",
    section: "page",
    label: "Research-Use-Only Policy",
    description: "The whole page.",
    access: owner,
    schema: legalPageSchema,
    defaults: RESEARCH_USE_ONLY_DEFAULT,
    defaultsFor: ({ minimumAge }) => buildResearchUseOnlyDefault(minimumAge),
    refresh: { paths: ["/research-use-only"] },
  }),
  "compliance/notices": define({
    page: "compliance",
    section: "notices",
    label: "Compliance notices",
    description:
      "The research-use-only lines used in the footer, the product and inquiry pages, share images, the page tag and both confirmation emails.",
    access: owner,
    schema: complianceNoticesSchema,
    defaults: COMPLIANCE_DEFAULT,
    refresh: "site",
  }),
} as const;

export type SectionId = keyof typeof SECTIONS;
export type SectionContent<I extends SectionId> = z.output<(typeof SECTIONS)[I]["schema"]>;

export function isSectionId(value: string): value is SectionId {
  return Object.hasOwn(SECTIONS, value);
}

export function sectionIdOf(page: string, section: string): SectionId | null {
  const id = `${page}/${section}`;
  return isSectionId(id) ? id : null;
}

/** The pages staff see, in order, with a label each. */
export const CONTENT_PAGES = [
  { id: "home", label: "Home page" },
  { id: "about", label: "About page" },
  { id: "contact", label: "Contact page" },
  { id: "lab-testing", label: "Lab testing page" },
  { id: "site", label: "Every page: shipping line and footer" },
  { id: "legal-privacy", label: "Legal: Privacy Policy" },
  { id: "legal-terms", label: "Legal: Terms of Use" },
  { id: "legal-shipping", label: "Legal: Shipping & Payment" },
  { id: "legal-research-use-only", label: "Legal: Research-Use-Only Policy" },
  { id: "compliance", label: "Compliance notices" },
] as const;

/** The shipped text of a section, following Settings where it should. */
export function defaultsOf<I extends SectionId>(
  id: I,
  context: ContentContext = DEFAULT_CONTENT_CONTEXT,
): SectionContent<I> {
  const definition: SectionDefinition = SECTIONS[id];
  return (definition.defaultsFor?.(context) ?? definition.defaults) as SectionContent<I>;
}

/** Whether a section's shipped text follows a setting. */
export function followsSettings(id: SectionId): boolean {
  return Boolean((SECTIONS[id] as SectionDefinition).defaultsFor);
}

export function sectionIdsOfPage(page: string): SectionId[] {
  return (Object.keys(SECTIONS) as SectionId[]).filter((id) => SECTIONS[id].page === page);
}
