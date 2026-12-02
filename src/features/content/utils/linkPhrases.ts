import { ROUTES } from "@/constants/routes";

/**
 * Legal text is plain text. A few exact phrases link to the page they name, so the policy pages
 * keep their cross-links without staff typing a URL: the phrase in the text is the only switch,
 * and a link can only ever go to one of these pages.
 */
const LINK_PHRASES: readonly { phrase: string; href: string }[] = [
  { phrase: "Research-Use-Only Policy", href: ROUTES.researchUseOnly },
  { phrase: "Terms of Use", href: ROUTES.terms },
  { phrase: "Privacy Policy", href: ROUTES.privacy },
  { phrase: "Shipping & Payment", href: ROUTES.shipping },
  { phrase: "contact page", href: ROUTES.contact },
];

export type TextSegment = { text: string; href?: string };

/** Splits text into plain and linked segments. Case-sensitive, every occurrence. */
export function splitLinkedText(text: string): TextSegment[] {
  const pattern = new RegExp(
    `(${LINK_PHRASES.map((entry) => entry.phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
  );

  return text
    .split(pattern)
    .filter((part) => part !== "")
    .map((part) => {
      const match = LINK_PHRASES.find((entry) => entry.phrase === part);
      return match ? { text: part, href: match.href } : { text: part };
    });
}
