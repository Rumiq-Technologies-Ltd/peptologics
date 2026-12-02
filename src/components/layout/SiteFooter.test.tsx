import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SiteFooter } from "@/components/layout/SiteFooter";
import { FOOTER_DEFAULT } from "@/features/content/constants/defaults.pages";

function footer(contact?: { email?: string; phone?: string; address?: string }) {
  return render(<SiteFooter text={FOOTER_DEFAULT} complianceNotice="Notice" contact={contact} />);
}

describe("SiteFooter contact details (D50)", () => {
  it("shows no contact row and no empty label while Settings has nothing", () => {
    footer({});
    expect(screen.queryByRole("link", { name: /@/ })).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(document.querySelector("address")).toBeNull();
  });

  it("shows only the email while that is all there is", () => {
    footer({ email: "hello@peptologics.com" });
    expect(screen.getByRole("link", { name: "hello@peptologics.com" })).toHaveAttribute(
      "href",
      "mailto:hello@peptologics.com",
    );
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(document.querySelector("address")).toBeNull();
  });

  it("shows the phone as a dialable link and the address as typed once filled", () => {
    footer({
      email: "hello@peptologics.com",
      phone: "+1 (555) 010-0100",
      address: "1 Lab Way\nSpringfield",
    });
    expect(screen.getByRole("link", { name: "+1 (555) 010-0100" })).toHaveAttribute(
      "href",
      "tel:+15550100100",
    );
    expect(document.querySelector("address")).toHaveTextContent("1 Lab Way Springfield");
  });

  it("works without a contact prop at all", () => {
    render(<SiteFooter text={FOOTER_DEFAULT} complianceNotice="Notice" />);
    expect(screen.getByText("Notice")).toBeInTheDocument();
  });
});
