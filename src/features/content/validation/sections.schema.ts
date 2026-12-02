import { z } from "zod";

import { isContentImageReference } from "@/features/content/utils/contentImageRules";
import { mediaBaseUrl } from "@/lib/env.client";

import { optionalPlainText, plainText } from "./plainText";

/**
 * One schema per editable section (D46). The admin form, the server action and the public page
 * all read these, so a value that saves is a value that renders. Plain text only, with length
 * and list limits.
 */

export const MAX_FAQ_ITEMS = 20;
export const MAX_ABOUT_GROUPS = 6;
export const MAX_PARAGRAPHS = 6;
export const MAX_LEGAL_BLOCKS = 80;
export const MAX_LIST_ITEMS = 20;
export const STEP_COUNT = 4;
export const STAT_COUNT = 3;

/** The eyebrow, title and lead of a page's top section. */
export const pageIntroSchema = z.object({
  eyebrow: plainText("small heading above the title", 80),
  title: plainText("title", 120),
  lead: plainText("intro paragraph", 700),
});

export const homeHeroSchema = z.object({
  title: plainText("headline", 160),
  lead: plainText("intro paragraph", 700),
  primaryLabel: plainText("first button label", 40),
  secondaryLabel: plainText("second button label", 40),
  note: plainText("note under the buttons", 200),
});

export const homeStepsSchema = z.object({
  heading: plainText("heading", 120),
  steps: z
    .array(z.object({ title: plainText("step title", 60), detail: plainText("step text", 300) }))
    .length(STEP_COUNT),
});

export const homeStandardsSchema = z.object({
  heading: plainText("heading", 120),
  lead: plainText("paragraph", 400),
  stats: z
    .array(z.object({ figure: plainText("figure", 30), label: plainText("label", 60) }))
    .length(STAT_COUNT),
  buttonLabel: plainText("button label", 40),
  imageUrl: z
    .string()
    .refine((value) => isContentImageReference(value, mediaBaseUrl), "That picture is not valid."),
  imageWidth: z.number().int().min(100).max(4000),
  imageHeight: z.number().int().min(100).max(4000),
  imageAlt: plainText("picture description", 200),
  imageCaption: plainText("picture caption", 200),
});

export const homeFaqSchema = z.object({
  items: z
    .array(
      z.object({
        question: plainText("question", 200),
        answer: plainText("answer", 1000),
      }),
    )
    .min(1, "Keep at least one question.")
    .max(MAX_FAQ_ITEMS, `Keep it to ${MAX_FAQ_ITEMS} questions or fewer.`),
});

export const aboutMainSchema = z.object({
  groups: z
    .array(
      z.object({
        heading: plainText("heading", 100),
        paragraphs: z
          .array(plainText("paragraph", 1000))
          .min(1, "Keep at least one paragraph.")
          .max(MAX_PARAGRAPHS),
      }),
    )
    .min(1, "Keep at least one group.")
    .max(MAX_ABOUT_GROUPS),
});

export const aboutAsideSchema = z.object({
  heading: plainText("heading", 80),
  paragraphs: z.array(plainText("paragraph", 600)).min(1, "Keep at least one paragraph.").max(4),
});

const listItemSchema = z.object({
  lead: optionalPlainText("bold lead-in", 100).optional(),
  text: plainText("item text", 1000),
});

/** A legal page is a title and a sequence of headings, paragraphs and lists. */
export const legalBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), text: plainText("heading", 120) }),
  z.object({
    type: z.literal("paragraph"),
    lead: optionalPlainText("bold lead-in", 100).optional(),
    text: plainText("paragraph", 2000),
  }),
  z.object({
    type: z.literal("list"),
    ordered: z.boolean(),
    items: z
      .array(listItemSchema)
      .min(1, "Keep at least one item.")
      .max(MAX_LIST_ITEMS, `Keep it to ${MAX_LIST_ITEMS} items or fewer.`),
  }),
]);

export const legalPageSchema = z.object({
  eyebrow: plainText("small heading above the title", 40),
  title: plainText("title", 100),
  blocks: z
    .array(legalBlockSchema)
    .min(1, "Keep at least one block.")
    .max(MAX_LEGAL_BLOCKS, `Keep it to ${MAX_LEGAL_BLOCKS} blocks or fewer.`),
});

export const shippingPromotionSchema = z.object({
  text: plainText("shipping line", 80),
});

export const footerSchema = z.object({
  description: plainText("footer description", 300),
  legalLine: plainText("footer legal line", 300),
});

export const complianceNoticesSchema = z.object({
  short: plainText("short notice", 150),
  long: plainText("long notice", 400),
});

export type PageIntro = z.output<typeof pageIntroSchema>;
export type HomeHero = z.output<typeof homeHeroSchema>;
export type HomeSteps = z.output<typeof homeStepsSchema>;
export type HomeStandards = z.output<typeof homeStandardsSchema>;
export type HomeFaq = z.output<typeof homeFaqSchema>;
export type AboutMain = z.output<typeof aboutMainSchema>;
export type AboutAside = z.output<typeof aboutAsideSchema>;
export type LegalBlock = z.output<typeof legalBlockSchema>;
export type LegalPage = z.output<typeof legalPageSchema>;
export type ShippingPromotion = z.output<typeof shippingPromotionSchema>;
export type SiteFooterText = z.output<typeof footerSchema>;
export type ComplianceNotices = z.output<typeof complianceNoticesSchema>;
