import Link from "next/link";

import { splitLinkedText } from "@/features/content/utils/linkPhrases";

/** Plain text in which a few exact phrases link to the page they name (see `linkPhrases`). */
export function LinkedText({ text }: { text: string }) {
  return (
    <>
      {splitLinkedText(text).map((segment, index) =>
        segment.href ? (
          <Link key={index} href={segment.href}>
            {segment.text}
          </Link>
        ) : (
          segment.text
        ),
      )}
    </>
  );
}
