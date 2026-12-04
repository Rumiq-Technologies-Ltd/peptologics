import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

describe("disabled fields", () => {
  it("use the muted look with a not-allowed cursor, not a faded box", () => {
    render(
      <>
        <Input aria-label="Name" disabled />
        <Textarea aria-label="Note" disabled />
      </>,
    );

    for (const field of [screen.getByLabelText("Name"), screen.getByLabelText("Note")]) {
      expect(field.className).toContain("disabled:bg-ink-50");
      expect(field.className).toContain("disabled:text-ink-700");
      expect(field.className).toContain("disabled:cursor-not-allowed");
      expect(field.className).not.toContain("opacity-50");
      expect(field).toBeDisabled();
    }
  });
});
