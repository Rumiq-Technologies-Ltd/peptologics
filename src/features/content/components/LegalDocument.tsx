import type { LegalPage } from "@/features/content/validation/sections.schema";

import { LinkedText } from "./LinkedText";

function Lead({ lead }: { lead?: string }) {
  return lead ? (
    <>
      <strong>{lead}</strong>{" "}
    </>
  ) : null;
}

/**
 * A policy page from its content. Inside the legal layout, which styles bare `h1`, `h2`, `p`,
 * `ul` and `ol`, so the markup stays plain. Plain text only: React escapes everything.
 */
export function LegalDocument({ page }: { page: LegalPage }) {
  return (
    <article>
      <p className="text-eyebrow text-brand-800 uppercase">{page.eyebrow}</p>
      <h1 className="mt-3">{page.title}</h1>

      {page.blocks.map((block, index) => {
        if (block.type === "heading") return <h2 key={index}>{block.text}</h2>;

        if (block.type === "paragraph") {
          return (
            <p key={index}>
              <Lead lead={block.lead} />
              <LinkedText text={block.text} />
            </p>
          );
        }

        const Tag = block.ordered ? "ol" : "ul";
        return (
          <Tag key={index}>
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>
                <Lead lead={item.lead} />
                <LinkedText text={item.text} />
              </li>
            ))}
          </Tag>
        );
      })}
    </article>
  );
}
