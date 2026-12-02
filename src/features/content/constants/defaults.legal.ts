import { SITE_NAME } from "@/constants/site";
import { DEFAULT_MINIMUM_AGE } from "@/features/settings/constants/defaults";

import type { LegalBlock, LegalPage } from "@/features/content/validation/sections.schema";

/**
 * The four policy pages as shipped. Owner-only to edit (D46). The wording is unchanged from the
 * pages these replaced, including the open client and counsel questions, which still need
 * answers before launch:
 *
 * TODO(legal): counsel review of all four pages.
 * TODO(client): privacy retention period (open question 14) and analytics wording (16);
 * shipping and returns details and accepted payment methods (open question 18).
 */

const heading = (text: string): LegalBlock => ({ type: "heading", text });
const paragraph = (text: string, lead?: string): LegalBlock =>
  lead ? { type: "paragraph", lead, text } : { type: "paragraph", text };
const list = (items: string[], ordered = false): LegalBlock => ({
  type: "list",
  ordered,
  items: items.map((text) => ({ text })),
});

export const PRIVACY_DEFAULT: LegalPage = {
  eyebrow: "Legal",
  title: "Privacy Policy",
  blocks: [
    paragraph(
      `This policy explains what information ${SITE_NAME} collects, why, and what we do with it. We collect as little as possible and use it only to answer your inquiry.`,
    ),
    heading("What we collect"),
    paragraph("When you submit an inquiry, we collect only what we need to respond and to ship:"),
    list([
      "Your name, email address, and phone number",
      "Your shipping address",
      "The products and quantities on your inquiry list",
      "Any notes you choose to add",
      "The date and time you acknowledged our Research-Use-Only policy",
    ]),
    paragraph(
      "We do not collect payment information anywhere on this website, because no payment is taken here.",
    ),
    heading("Abuse prevention"),
    paragraph(
      "To stop automated submissions filling our inbox, we count recent submissions per visitor. We do this using a one-way cryptographic hash of your IP address, salted with a secret only we hold. We do not store your IP address itself, and the hash cannot be reversed to recover it.",
    ),
    heading("How we use it"),
    paragraph("We use your information to:"),
    list([
      "Respond to your inquiry and prepare a quotation",
      "Confirm availability and lot documentation",
      "Arrange payment and dispatch with you directly",
      "Keep a record of the transaction",
    ]),
    paragraph(
      "We do not share it with advertisers, data brokers, or anyone else for marketing. We will not add you to a marketing list because you submitted an inquiry.",
      "We do not sell your data.",
    ),
    heading("Who else sees it"),
    paragraph(
      "Only the service providers needed to operate the site and reach you, each acting on our instructions:",
    ),
    list([
      "Our hosting provider, which serves this website",
      "Our database provider, which stores your inquiry",
      "Our email provider, which delivers your inquiry to our team",
    ]),
    paragraph(
      "We may also disclose information where the law requires it. Otherwise we will not disclose it.",
    ),
    heading("How long we keep it"),
    paragraph(
      "We keep inquiry records for as long as needed to answer you, fulfil an order, and meet our record-keeping obligations. If you would like your information removed, contact us and we will do so unless we are required to retain it.",
    ),
    heading("Cookies and analytics"),
    paragraph(
      "This website does not use advertising or tracking cookies. Your acknowledgement of our Research-Use-Only policy is stored in your browser's local storage on your own device, not sent to us, so you are not asked to accept it on every visit. Clearing your browser data removes it.",
    ),
    heading("Your choices"),
    paragraph(
      "You can ask us what we hold about you, ask us to correct it, or ask us to delete it. Contact us through the contact page and we will respond.",
    ),
    heading("Security"),
    paragraph(
      "Traffic to this website is encrypted in transit. Inquiry records are stored in a database that is not publicly readable, and access is limited to what is needed to operate the service. No system is perfectly secure, but we do not collect more than we need, which is the most effective protection available.",
    ),
    heading("Changes"),
    paragraph(
      "We may update this policy. The version published here at the time you use the site is the version that applies.",
    ),
  ],
};

/** The Terms of Use with the minimum age from Settings (D50). */
export const buildTermsDefault = (minimumAge: number): LegalPage => ({
  eyebrow: "Legal",
  title: "Terms of Use",
  blocks: [
    paragraph(
      `These terms govern your use of ${SITE_NAME}.com. By accessing this website you agree to them. If you do not, you must not use the site.`,
    ),
    heading("1. Eligibility"),
    paragraph(
      `You must be at least ${minimumAge} years of age and either a qualified researcher or acting on behalf of a licensed research institution or business. You are responsible for holding any licence, registration, or institutional approval that applies to you.`,
    ),
    heading("2. Research use only"),
    paragraph(
      "Every product listed is supplied for in-vitro laboratory research use only. Products are not for human or animal consumption and are not approved for therapeutic use. Our full Research-Use-Only Policy forms part of these terms.",
    ),
    paragraph(
      "You agree not to resell, redistribute, or supply any product for human or animal use, and not to represent any product as suitable for such use.",
    ),
    heading("3. No medical advice"),
    paragraph(
      `Nothing on this website is medical, clinical, veterinary, or scientific advice, or a recommendation to purchase or use any product. ${SITE_NAME} is not a pharmacy and does not provide dosing or administration guidance.`,
    ),
    heading("4. Inquiries, pricing and orders"),
    paragraph(
      "This website does not process payments and does not conclude a sale. Submitting an inquiry is a request for a quotation, not an order, and does not create a binding contract.",
    ),
    paragraph(
      "Pricing shown is indicative list pricing and may change. Availability, lot documentation and final pricing are confirmed by a representative before any transaction. We may decline any inquiry at our discretion, including where we cannot satisfy ourselves as to eligibility.",
    ),
    heading("5. Accuracy of information you provide"),
    paragraph(
      "You agree that the information you submit is accurate and that you are authorised to submit it. Providing false eligibility information is a breach of these terms.",
    ),
    heading("6. Shipping, returns and cancellations"),
    paragraph(
      "Shipping arrangements are confirmed in your quotation. Given the nature of these materials, returns are limited. See Shipping & Payment for current details.",
    ),
    paragraph(
      "For damaged or incorrect items, contact us promptly on receipt so we can put it right.",
    ),
    heading("7. Intellectual property"),
    paragraph(
      `The ${SITE_NAME} name, logo, site content and product listings are our property or used with our permission. You may not copy or reuse them without written consent.`,
    ),
    heading("8. Limitation of liability"),
    paragraph(
      `Products are supplied for research use by qualified professionals, and you assume full responsibility for their handling, storage, and use in your setting. To the maximum extent permitted by law, ${SITE_NAME} is not liable for any loss or damage arising from misuse of a product, from use outside laboratory research, or from failure to comply with applicable law.`,
    ),
    paragraph("Nothing in these terms excludes liability that cannot lawfully be excluded."),
    heading("9. Changes"),
    paragraph(
      "We may update these terms. The version published on this page at the time you use the site is the version that applies.",
    ),
    heading("10. Contact"),
    paragraph("Questions about these terms can be sent through our contact page."),
  ],
});

export const SHIPPING_DEFAULT: LegalPage = {
  eyebrow: "Ordering",
  title: "Shipping & Payment",
  blocks: [
    paragraph(
      `${SITE_NAME} does not take payment on this website. Everything is arranged directly with a representative after you submit an inquiry, which is what lets us confirm eligibility, availability and lot documentation before anything is charged.`,
    ),
    heading("How an order is placed"),
    {
      type: "list",
      ordered: true,
      items: [
        {
          lead: "Submit an inquiry.",
          text: "Build a list, add your contact and shipping details, and send it. Nothing is charged at this point and no order is created.",
        },
        {
          lead: "We reply with a quotation.",
          text: "A representative confirms availability, lot documentation, shipping cost, and the final total.",
        },
        {
          lead: "You approve it.",
          text: "Payment is arranged directly with the representative.",
        },
        {
          lead: "We dispatch.",
          text: "Your order is packed and sent with tracking.",
        },
      ],
    },
    heading("Pricing"),
    paragraph(
      "Prices on the catalog are indicative list prices per vial. They do not include shipping, and they are not a quotation. Cost per milligram is shown so you can compare value across vial sizes; we omit it for multi-peptide blends, where the figure is not comparable.",
    ),
    heading("Payment"),
    paragraph(
      "Payment methods are confirmed with your quotation. No payment details are ever entered on this website, and we never ask for them by email.",
    ),
    heading("Packing and handling"),
    paragraph(
      "Products are supplied as lyophilized powder in sealed vials, packed in tamper-evident packaging with temperature-controlled materials appropriate to the shipment. Storage conditions are stated on the Certificate of Analysis where one is published.",
    ),
    heading("Shipping times and costs"),
    paragraph(
      "Shipping cost and expected transit time are confirmed in your quotation, since both depend on the destination and the size of the order. Every shipment is tracked and you will receive the tracking reference on dispatch.",
    ),
    heading("Damaged, incorrect or missing items"),
    paragraph(
      "Inspect your shipment on arrival. If anything is damaged, incorrect, or missing, contact us promptly with your order number and we will put it right.",
    ),
    heading("Returns"),
    paragraph(
      "Given the nature of these materials, returns are limited: once a vial has left our control we cannot verify its storage conditions, so we cannot resupply it to anyone else. This is a product-integrity constraint rather than a commercial one. See our Terms of Use.",
    ),
    heading("Questions"),
    paragraph(
      "Ask before you order rather than after — a representative would far rather answer a question up front. Reach us through the contact page.",
    ),
  ],
};

/** The Research-Use-Only Policy with the minimum age from Settings (D50). */
export const buildResearchUseOnlyDefault = (minimumAge: number): LegalPage => ({
  eyebrow: "Compliance",
  title: "Research-Use-Only Policy",
  blocks: [
    paragraph(
      `This policy governs the supply and intended use of every product listed by ${SITE_NAME}. It applies to all visitors and all purchasers, without exception.`,
    ),
    heading("What we supply"),
    paragraph(
      `${SITE_NAME} supplies lyophilized peptide compounds intended exclusively for laboratory and in-vitro research conducted by qualified professionals. Our products are chemical reagents. They are not drugs, not dietary supplements, not cosmetics, and not medical devices.`,
    ),
    heading("Not for human or animal use"),
    paragraph(
      "Our products are not for human or animal consumption. They must not be administered to humans or animals by any route, and must not be used in any diagnostic or therapeutic procedure.",
    ),
    paragraph(
      "No product listed on this website has been approved by the United States Food and Drug Administration, or by any comparable authority, for therapeutic use.",
    ),
    heading("We are not a pharmacy"),
    paragraph(
      `${SITE_NAME} is not a pharmacy, a compounding facility, or a healthcare provider. We do not and will not provide:`,
    ),
    list([
      "Dosing information, protocols, or administration guidance of any kind",
      "Medical, clinical, veterinary, or nutritional advice",
      "Diluents, bacteriostatic water, syringes, needles, or any administration materials",
      "Any recommendation to purchase or use any product for any purpose",
    ]),
    paragraph(
      "Requests for any of the above will not be answered. This is not a matter of policy preference; providing them would be inconsistent with the research-only basis on which these products are supplied.",
    ),
    heading("Who we are able to supply"),
    paragraph(`To purchase from ${SITE_NAME} you must:`),
    list(
      [
        `Be at least ${minimumAge} years of age.`,
        "Be a qualified researcher, or be purchasing on behalf of a licensed research institution or business, for lawful laboratory use only.",
        "Hold any licence, registration, or institutional approval that applies to you in your jurisdiction.",
      ],
      true,
    ),
    paragraph(
      "You are solely responsible for determining and complying with the laws, regulations, and institutional requirements that apply where you are. We cannot advise you on them.",
    ),
    heading("Handling and storage"),
    paragraph(
      "Products are supplied as lyophilized powder in sealed vials. Handle them as laboratory reagents, using appropriate personal protective equipment and containment for your setting. Storage conditions are stated on the Certificate of Analysis supplied with your order.",
    ),
    heading("Analytical documentation"),
    paragraph(
      "Laboratory reports are published on the Lab Testing page. Documentation for a specific lot may be requested. A Certificate of Analysis applies only to the specific lot it identifies. Independent verification remains the responsibility of the purchaser.",
    ),
    heading("Pricing and orders"),
    paragraph(
      "Pricing shown on this website is indicative list pricing. This website does not process payments. Availability, lot documentation, and final pricing are confirmed by a representative before any transaction takes place.",
    ),
    heading("Acknowledgement"),
    paragraph(
      "Access to this website is conditional on acknowledging this policy. If you do not accept it, you must not use this website. See also our Terms of Use and Privacy Policy.",
    ),
  ],
});

export const TERMS_DEFAULT: LegalPage = buildTermsDefault(DEFAULT_MINIMUM_AGE);
export const RESEARCH_USE_ONLY_DEFAULT: LegalPage =
  buildResearchUseOnlyDefault(DEFAULT_MINIMUM_AGE);
