import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import LegalLayout from "@/app/(site)/(legal)/layout";
import { LegalProse } from "@/components/layout/LegalProse";

describe("the legal layout", () => {
  it("renders exactly what the shared LegalProse renders, so the public pages do not change", () => {
    const body = (
      <article>
        <h1>Terms of Use</h1>
        <p>Plain text.</p>
      </article>
    );
    const publicPage = render(<LegalLayout>{body}</LegalLayout>).container.innerHTML;
    const shared = render(<LegalProse>{body}</LegalProse>).container.innerHTML;

    expect(publicPage).toBe(shared);
    expect(publicPage).toContain("max-w-prose");
    expect(publicPage).toContain("[&amp;_ol]:list-decimal");
  });
});
