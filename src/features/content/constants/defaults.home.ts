import { SITE_NAME } from "@/constants/site";

import type {
  HomeFaq,
  HomeHero,
  HomeStandards,
  HomeSteps,
} from "@/features/content/validation/sections.schema";

/** The home page text as shipped. A section nobody edited renders exactly this (D46). */

export const HOME_HERO_DEFAULT: HomeHero = {
  title: "Research-grade peptides, documented lot by lot.",
  lead: `${SITE_NAME} supplies lyophilized research peptides with lot documentation available on request. Compare list pricing and cost per milligram, build an inquiry list, and a representative will confirm availability and provide a formal quotation.`,
  primaryLabel: "Browse products",
  secondaryLabel: "Lab testing & COAs",
  note: "No online payment. Every inquiry is reviewed and answered by a representative.",
};

export const HOME_STEPS_DEFAULT: HomeSteps = {
  heading: "From inquiry to dispatch in four steps",
  steps: [
    {
      title: "Build your list",
      detail:
        "Select compounds and vial sizes. Pricing shown is indicative list pricing, with cost per milligram so you can compare across sizes.",
    },
    {
      title: "Submit an inquiry",
      detail:
        "Send us your list with your contact and shipping details. No payment is taken on this website.",
    },
    {
      title: "Receive a quotation",
      detail:
        "A representative confirms availability, lot documentation and final pricing by email.",
    },
    {
      title: "Dispatch",
      detail: "Once you approve the quotation, your order is packed and dispatched with tracking.",
    },
  ],
};

export const HOME_STANDARDS_DEFAULT: HomeStandards = {
  heading: "Lot documentation, available on request",
  lead: "Published reports describe HPLC purity and mass-spectrometry identity results for the lots they identify.",
  stats: [
    { figure: "HPLC + MS", label: "Standard analytical panel" },
    { figure: "Published", label: "Laboratory reports" },
    { figure: "Lyophilized", label: "Supplied as sealed powder" },
  ],
  buttonLabel: "About our testing",
  imageUrl: "/coa/bpc-157-10mg.webp",
  imageWidth: 1275,
  imageHeight: 1650,
  imageAlt: "Certificate of Analysis for BPC-157 10 mg",
  imageCaption: "A published Certificate of Analysis, from the lab-testing library.",
};

export const HOME_FAQ_DEFAULT: HomeFaq = {
  items: [
    {
      question: "Are these products for human use?",
      answer:
        "No. They are supplied for in-vitro laboratory research only, are not approved by the FDA or any comparable authority for therapeutic use, and must not be administered to humans or animals.",
    },
    {
      question: "Do you provide dosing or administration guidance?",
      answer:
        "No. We are not a pharmacy and do not provide dosing information, protocols, or medical advice. We do not supply syringes or other administration materials.",
    },
    {
      question: "How do I order if the website does not take payment?",
      answer:
        "Build an inquiry list and submit it. A representative confirms availability and final pricing, then arranges payment and dispatch with you directly.",
    },
    {
      question: "Can I see a Certificate of Analysis before ordering?",
      answer:
        "Published laboratory reports are on the Lab Testing page. Ask a representative about documentation for a specific lot. A COA applies only to the lot it identifies.",
    },
    {
      question: "What is cost per milligram, and why do you show it?",
      answer:
        "It is the vial price divided by the milligrams it contains. It lets you compare value across vial sizes, since larger vials are often lower per milligram. We do not show it for multi-peptide blends, where the figure is not comparable.",
    },
    {
      question: "How are products supplied and stored?",
      answer:
        "As lyophilized powder in sealed vials. Storage conditions are stated on the Certificate of Analysis. Shipments use temperature-controlled packaging.",
    },
    {
      question: "Who are you able to supply?",
      answer:
        "Purchasers must be at least 21 and either a qualified researcher or acting for a licensed institution or business. You are responsible for licensing and compliance in your jurisdiction.",
    },
    {
      question: "How is my information used?",
      answer:
        "Only to respond to your inquiry and fulfil an order. We do not sell your data. See our Privacy Policy.",
    },
  ],
};
