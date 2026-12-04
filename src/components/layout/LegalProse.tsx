import type { ReactNode } from "react";

import { Section } from "@/components/layout/Section";

/**
 * The shared prose container for the policy pages: a readable measure and consistent typography
 * for bare `h1`, `h2`, `p`, `ul` and `ol`, so the text of each page stays plain markup.
 *
 * Used by the public legal layout and by the admin's Content preview, so what staff preview is
 * styled by the same classes as what visitors read.
 */
export function LegalProse({ children }: { children: ReactNode }) {
  return (
    <Section>
      <div className="[&_a]:text-brand-600 [&_h1]:text-h2 [&_h1]:text-ink-950 [&_h2]:text-h3 [&_h2]:text-ink-950 [&_h3]:text-ink-950 [&_p]:text-ink-700 mx-auto max-w-prose [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-2 [&_h1]:font-bold [&_h2]:mt-10 [&_h2]:font-semibold [&_h3]:mt-6 [&_h3]:font-semibold [&_li]:mt-2 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mt-4 [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6">
        {children}
      </div>
    </Section>
  );
}
