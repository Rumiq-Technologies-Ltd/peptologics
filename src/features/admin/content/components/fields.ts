import type { SectionId } from "@/features/content/constants/registry";

/**
 * How each section's form is laid out. The schema decides what is valid; this only decides what is
 * shown and in which order. Plain data, so the form is one generic renderer, not one form each.
 */

export type FieldSpec =
  | { kind: "text"; name: string; label: string; hint?: string }
  | { kind: "textarea"; name: string; label: string; hint?: string }
  | {
      kind: "stringList";
      name: string;
      label: string;
      itemLabel: string;
      max: number;
    }
  | {
      kind: "objectList";
      name: string;
      label: string;
      itemLabel: string;
      fields: FieldSpec[];
      /** A fixed list can be edited but not added to, removed from or reordered. */
      fixed?: boolean;
      max?: number;
      newItem?: Record<string, unknown>;
    }
  | { kind: "blocks"; name: string }
  | { kind: "image" };

const intro: FieldSpec[] = [
  { kind: "text", name: "eyebrow", label: "Small heading above the title" },
  { kind: "text", name: "title", label: "Title" },
  { kind: "textarea", name: "lead", label: "Intro paragraph" },
];

const legal: FieldSpec[] = [
  { kind: "text", name: "eyebrow", label: "Small heading above the title" },
  { kind: "text", name: "title", label: "Title" },
  { kind: "blocks", name: "blocks" },
];

export const SECTION_FIELDS: Record<SectionId, FieldSpec[]> = {
  "home/hero": [
    { kind: "text", name: "title", label: "Headline" },
    { kind: "textarea", name: "lead", label: "Intro paragraph" },
    { kind: "text", name: "primaryLabel", label: "First button label", hint: "Goes to Products." },
    {
      kind: "text",
      name: "secondaryLabel",
      label: "Second button label",
      hint: "Goes to Lab testing.",
    },
    { kind: "text", name: "note", label: "Note under the buttons" },
  ],
  "home/steps": [
    { kind: "text", name: "heading", label: "Heading" },
    {
      kind: "objectList",
      name: "steps",
      label: "Steps",
      itemLabel: "Step",
      fixed: true,
      fields: [
        { kind: "text", name: "title", label: "Title" },
        { kind: "textarea", name: "detail", label: "Text" },
      ],
    },
  ],
  "home/standards": [
    { kind: "text", name: "heading", label: "Heading" },
    { kind: "textarea", name: "lead", label: "Paragraph" },
    {
      kind: "objectList",
      name: "stats",
      label: "The three figures",
      itemLabel: "Figure",
      fixed: true,
      fields: [
        { kind: "text", name: "figure", label: "Figure" },
        { kind: "text", name: "label", label: "Label" },
      ],
    },
    { kind: "text", name: "buttonLabel", label: "Button label", hint: "Goes to Lab testing." },
    { kind: "image" },
  ],
  "home/faq": [
    {
      kind: "objectList",
      name: "items",
      label: "Questions",
      itemLabel: "Question",
      max: 20,
      newItem: { question: "", answer: "" },
      fields: [
        { kind: "text", name: "question", label: "Question" },
        { kind: "textarea", name: "answer", label: "Answer" },
      ],
    },
  ],
  "about/hero": intro,
  "about/main": [
    {
      kind: "objectList",
      name: "groups",
      label: "Groups",
      itemLabel: "Group",
      max: 6,
      newItem: { heading: "", paragraphs: [""] },
      fields: [
        { kind: "text", name: "heading", label: "Heading" },
        {
          kind: "stringList",
          name: "paragraphs",
          label: "Paragraphs",
          itemLabel: "Paragraph",
          max: 6,
        },
      ],
    },
  ],
  "about/aside": [
    { kind: "text", name: "heading", label: "Heading" },
    {
      kind: "stringList",
      name: "paragraphs",
      label: "Paragraphs",
      itemLabel: "Paragraph",
      max: 4,
    },
  ],
  "contact/intro": intro,
  "lab-testing/intro": intro,
  "site/shipping-promotion": [
    {
      kind: "text",
      name: "text",
      label: "Shipping line",
      hint: "Shown across the top of every page.",
    },
  ],
  "site/footer": [
    { kind: "textarea", name: "description", label: "Footer description" },
    {
      kind: "textarea",
      name: "legalLine",
      label: "Legal line",
      hint: "Follows “© 2026 PeptoLogics.com.” in the footer.",
    },
  ],
  "legal-privacy/page": legal,
  "legal-terms/page": legal,
  "legal-shipping/page": legal,
  "legal-research-use-only/page": legal,
  "compliance/notices": [
    {
      kind: "text",
      name: "short",
      label: "Short notice",
      hint: "Share images and the page tag.",
    },
    {
      kind: "textarea",
      name: "long",
      label: "Long notice",
      hint: "Footer, product and inquiry pages, and both confirmation emails.",
    },
  ],
};
