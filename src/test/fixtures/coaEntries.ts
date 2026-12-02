import type { CoaEntry, CoaVerification } from "@/features/coa/constants/coaEntry";

/**
 * Synthetic COA entries for tests only. Real report data lives in DynamoDB (D42); every code and
 * lot here is made up, and nothing in the application imports this file.
 */
const bio = (reportId: string): CoaVerification => ({ labId: "bioviridian", reportId });
const axiom = (reportId: string): CoaVerification => ({ labId: "axiom", reportId });

export const TEST_COA_ENTRIES: Readonly<Record<string, CoaEntry>> = {
  // Axiom reports hosted as PDFs.
  "mots-c-10mg": {
    current: [
      {
        verification: axiom("AX-2026-0001-AAAA"),
        lot: "TEST-LOT-01",
        purity: "99.51%",
        file: "/coa/AX-2026-0001-AAAA.pdf",
      },
    ],
  },
  "ipamorelin-10mg": {
    current: [
      {
        verification: axiom("AX-2026-0002-BBBB"),
        lot: "TEST-LOT-02",
        purity: "99.88%",
        file: "/coa/AX-2026-0002-BBBB.pdf",
      },
    ],
    previous: {
      verification: bio("COA0009"),
      lot: "TEST-LOT-03",
      purity: "99.72%",
      file: "/coa/ipamorelin-10mg.webp",
    },
  },
  "tesamorelin-20mg": {
    current: [
      {
        verification: axiom("AX-2026-0003-CCCC"),
        lot: "TEST-LOT-04",
        purity: "99.9%",
        file: "/coa/AX-2026-0003-CCCC.pdf",
      },
    ],
    previous: {
      verification: bio("COA0003"),
      lot: "TEST-LOT-05",
      purity: "99.73%",
      file: "/coa/tesamorelin-10mg.webp",
      label: "Previous certificate · 10 mg lot",
    },
  },
  "cjc-ipa-10mg": {
    current: [
      {
        verification: axiom("AX-2026-0004-DDDD"),
        lot: "TEST-LOT-06",
        // The lab reports each component; this is their mean.
        purity: "99.78% (mean of the two components)",
        file: "/coa/AX-2026-0004-DDDD.pdf",
      },
    ],
  },

  // Link-only (D22, D25): the lab's record, never a copy of the report.
  "pl3-10mg": {
    current: [{ verification: axiom("AX-2026-0005-EEEE"), lot: "TEST-LOT-07", purity: "99.93%" }],
  },
  "pl3-30mg": {
    current: [
      { verification: axiom("AX-2026-0006-FFFF"), lot: "TEST-LOT-08", purity: "99.53%" },
      { verification: bio("COA0001"), lot: "TEST-LOT-09", purity: "99.76%" },
    ],
  },
  "pl2-30mg": {
    current: [{ verification: bio("COA0002"), lot: "TEST-LOT-10", purity: "99.73%" }],
  },

  // Hosted Bioviridian scans.
  "bpc-157-10mg": {
    current: [
      {
        verification: bio("COA0005"),
        lot: "TEST-LOT-11",
        purity: "99.78%",
        file: "/coa/bpc-157-10mg.webp",
      },
    ],
  },
  "mots-c-40mg": {
    current: [
      {
        verification: bio("COA0004"),
        lot: "TEST-LOT-12",
        purity: "99.76%",
        file: "/coa/mots-c-40mg.webp",
      },
    ],
  },
  "ghk-cu-100mg": {
    current: [
      {
        verification: bio("COA0006"),
        lot: "TEST-LOT-13",
        purity: "99.68%",
        file: "/coa/ghk-cu-100mg.webp",
      },
    ],
  },
  "kpv-10mg": {
    current: [
      {
        verification: bio("COA0007"),
        lot: "TEST-LOT-14",
        purity: "99.78%",
        file: "/coa/kpv-10mg.webp",
      },
    ],
  },
  "wolverine-20mg": {
    current: [
      {
        verification: bio("COA0008"),
        lot: "TEST-LOT-15",
        purity: "99.74%",
        file: "/coa/wolverine-20mg.webp",
      },
    ],
  },

  // Reports issued to other companies. They stay as they are today, pending the owner's
  // decision (D27), and have nothing of ours to verify, so no lab and no button.
  "ss-31-10mg": { current: [{ verification: null, file: "/coa/ss-31-10mg.jpg" }] },
  "nad-plus-500mg": { current: [{ verification: null, file: "/coa/nad-plus-500mg.jpg" }] },
};
