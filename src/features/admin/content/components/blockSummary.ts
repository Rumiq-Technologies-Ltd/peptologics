/** The first line of a legal-page block, for its collapsed row. Plain text only. */

export type BlockValue =
  | { type: "heading"; text?: string }
  | { type: "paragraph"; lead?: string; text?: string }
  | { type: "list"; ordered?: boolean; items?: { lead?: string; text?: string }[] };

export const BLOCK_NAMES = { heading: "Heading", paragraph: "Paragraph", list: "List" } as const;

const MAX_LENGTH = 90;

function oneLine(value: string): string {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length > MAX_LENGTH ? `${flat.slice(0, MAX_LENGTH - 1).trimEnd()}…` : flat;
}

/** What a collapsed block shows after its type: its first line, or "(empty)" while unwritten. */
export function blockSummary(block: BlockValue | undefined): string {
  if (!block) return "(empty)";
  const first =
    block.type === "heading"
      ? block.text
      : block.type === "paragraph"
        ? [block.lead, block.text].filter(Boolean).join(" ")
        : [block.items?.[0]?.lead, block.items?.[0]?.text].filter(Boolean).join(" ");
  const text = oneLine(first ?? "");
  return text || "(empty)";
}
