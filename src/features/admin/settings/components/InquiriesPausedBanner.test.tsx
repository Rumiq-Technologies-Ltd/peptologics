import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { InquiriesPausedBanner } from "@/features/admin/settings/components/InquiriesPausedBanner";

const ACTIVE = { active: true, message: "Away", endsAt: null };

describe("InquiriesPausedBanner", () => {
  it("renders nothing while inquiries are on", () => {
    const { container } = render(
      <InquiriesPausedBanner pause={{ active: false, message: "", endsAt: null }} role="owner" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("says inquiries are paused, with a link to Settings for the Owner", () => {
    render(<InquiriesPausedBanner pause={ACTIVE} role="owner" />);
    expect(screen.getByRole("status")).toHaveTextContent("Inquiries are paused.");
    expect(screen.getByRole("link", { name: "Open Settings" })).toHaveAttribute(
      "href",
      "/admin/settings/inquiries",
    );
  });

  it("tells an Editor too, without a link they cannot use", () => {
    render(<InquiriesPausedBanner pause={ACTIVE} role="editor" />);
    expect(screen.getByRole("status")).toHaveTextContent("Inquiries are paused.");
    expect(screen.queryByRole("link", { name: "Open Settings" })).not.toBeInTheDocument();
  });

  it("names the end time when there is one", () => {
    render(
      <InquiriesPausedBanner
        pause={{ ...ACTIVE, endsAt: "2026-12-12T09:00:00.000Z" }}
        role="owner"
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("switch back on by themselves at");
  });
});
