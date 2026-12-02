import {
  COMPLIANCE_NOTICE,
  COMPLIANCE_NOTICE_LONG,
  SHIPPING_PROMOTION,
  SITE_NAME,
  SITE_TAGLINE,
} from "@/constants/site";

import type {
  AboutAside,
  AboutMain,
  ComplianceNotices,
  PageIntro,
  ShippingPromotion,
  SiteFooterText,
} from "@/features/content/validation/sections.schema";

/** Text of the about, contact and lab-testing pages, the footer and the notices, as shipped. */

export const ABOUT_HERO_DEFAULT: PageIntro = {
  eyebrow: SITE_TAGLINE,
  title: "A supplier built around documentation",
  lead: `${SITE_NAME} supplies lyophilized research peptides for in-vitro laboratory work. Our proposition is not a wider catalog than anyone else's — it is that you can see what you are buying, compare it honestly, and get the paperwork for the lot you received.`,
};

export const ABOUT_MAIN_DEFAULT: AboutMain = {
  groups: [
    {
      heading: "What we supply",
      paragraphs: [
        "Research peptides as lyophilized powder in sealed vials. Every listing states the vial size, the list price, and the cost per milligram, so value is comparable across sizes rather than obscured by them.",
        "We do not include syringes or administration materials, and we do not supply anything intended for use in or on humans or animals.",
      ],
    },
    {
      heading: "Who we supply",
      paragraphs: [
        "Research institutions, universities, contract research organisations, and qualified independent researchers. Purchasers must be at least 21 and either a qualified researcher or acting on behalf of a licensed institution or business.",
      ],
    },
    {
      heading: "How we work",
      paragraphs: [
        "There is no checkout on this website, and that is deliberate. An inquiry is reviewed by a person who confirms availability, lot documentation and final pricing before anything is charged. It is slower than a card form and it is the right way to supply materials that carry eligibility conditions.",
      ],
    },
  ],
};

export const ABOUT_ASIDE_DEFAULT: AboutAside = {
  heading: "What we are not",
  paragraphs: [
    `${SITE_NAME} is not a pharmacy, a compounding facility, or a healthcare provider. We do not provide dosing information, administration guidance, or medical advice, and our products are not for human or animal consumption.`,
    "Nothing on this website is a recommendation to purchase or use any product for any purpose.",
  ],
};

export const CONTACT_INTRO_DEFAULT: PageIntro = {
  eyebrow: "Get in touch",
  title: "Contact us",
  lead: "Questions about availability, vial sizes, or lot documentation are welcome before you order. Send us a message below and a representative will answer it personally.",
};

export const LAB_TESTING_INTRO_DEFAULT: PageIntro = {
  eyebrow: "Analytical standards",
  title: "Lab testing and Certificates of Analysis",
  lead: "A vial is only as good as the paperwork that describes it. The laboratory reports below state purity and identity results for the lots they identify, and each can be verified with the lab that issued it.",
};

export const SHIPPING_PROMOTION_DEFAULT: ShippingPromotion = { text: SHIPPING_PROMOTION };

export const FOOTER_DEFAULT: SiteFooterText = {
  description:
    "Lyophilized research peptides supplied with lot documentation, for laboratory research use only.",
  legalLine: `All rights reserved. ${SITE_NAME} is not a pharmacy and does not provide medical advice.`,
};

export const COMPLIANCE_DEFAULT: ComplianceNotices = {
  short: COMPLIANCE_NOTICE,
  long: COMPLIANCE_NOTICE_LONG,
};
