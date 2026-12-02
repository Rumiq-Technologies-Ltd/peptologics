# Certificates of Analysis: the COA library and "Verify with lab"

Open **Lab testing** (`/lab-testing`) and press **View COA** on a product. A dialog shows the
laboratory, the lot and the purity as the lab states them, the lab's **code** with a **Copy code**
button, and a **Verify with lab** button that opens the lab's own record in a new tab.

The site publishes a copy (or only a pointer); the laboratory's own record is the authority. Nothing
here claims an accreditation (neither laboratory is ISO/IEC 17025 accredited), and a test fails the
build if the words appear.

## Where the COAs come from (D42)

DynamoDB is the only source: the lab-report items under each product, read with one Query on
`GSI1PK=COAS`, edited by the Owner at `/admin/lab-reports`. `CoaLibrary` gets them as `CoaEntry`, keyed by
product slug. No report data is kept in code: `src/features/coa/constants/coaEntry.ts` holds only the types
and display rules. `products.coa_url` is **unused**; nothing reads it.

`/lab-testing` is built from the catalog plus the COAs, and refreshes within about a minute of a change
(`revalidate = 60`).

| What                                     | File                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| The laboratories and their URLs          | `src/features/coa/constants/labs.ts` (code: adding a lab is a code change) |
| The COA types and display rules          | `src/features/coa/constants/coaEntry.ts`                                   |
| The COA repository (interface, DynamoDB) | `src/features/coa/services/coa.repository.ts` and `.dynamodb.ts`           |
| Reports to the `CoaEntry` shape          | `src/features/coa/services/coaEntry.mapper.ts`                             |
| The facts strip and Verify link          | `src/features/coa/components/CoaFacts.tsx`                                 |
| The library and dialog                   | `src/features/products/components/CoaLibrary.tsx`                          |
| The admin (rules, screens, upload)       | `src/features/admin/lab-reports/` (see [admin.md](./admin.md))             |

## One dialog that adapts to each report

Every COA opens the same dialog. What shows is derived from the entry read from DynamoDB; there is
no per-product code.

| COA type             | Header button   | Body                                          |
| -------------------- | --------------- | --------------------------------------------- |
| Hosted scan          | Verify with lab | facts, then the scan, then Open full size     |
| Hosted PDF           | Verify with lab | facts, then Open PDF (+ Previous certificate) |
| Link-only, one lab   | Verify with lab | facts only                                    |
| Link-only, two labs  | none            | one facts strip per lab, each with Verify     |
| Other-company report | none            | the scan, no Verify                           |

- The **facts strip** (lab, its warning, lot, purity, code with **Copy code**, one-line instruction)
  always sits above any scan.
- **Verify with lab** sits top right beside the close button when the current view has exactly one
  verifiable report, so it never scrolls out of sight. On a phone it shows as a shield and "Verify".
  The "Previous certificate" view counts as its own view with its own lab.
- Axiom opens `https://axiomanalyticslab.com/verify?coa=<id>` (the ID URL-encoded). Bioviridian has no
  per-report link, so it opens its COA search page and the customer pastes the code there.
- PL3, PL2 and Elora are link-only: no scan, image or PDF is shown or stored. The admin refuses a file on any
  `pl3-*`, `pl2-*` or `elora-*` product (`isLinkOnlySlug`). Elora joined in D46: its first report (Axiom
  `AX-2026-4592-ZKSN`) prints the product's old name, so the lab's own record is the report. Live `elora-5mg`
  has no report today, so nothing changed on the site; the rule only blocks a file being added later.

## "Previous certificate"

Only a product whose COA files are **all hosted on this site** and that has COAs from **both labs**
gets it (today IPA 10 mg and Tesamorelin 20 mg). Link-only products never do, even PL3 30 mg with
reports from two labs. `getPreviousReport()` enforces this; a unit test covers it. The older report is
labelled with its own lot ("Previous certificate · 10 mg lot" for Tesamorelin).

## Adding or replacing a certificate

The Owner uses `/admin/lab-reports` (see [admin.md](./admin.md)): pick the product, **Add report**, choose
the lab, type the code **exactly as the lab prints it**, the lot and purity, and optionally upload the file.
Open it on `/lab-testing` within a minute and check the dialog.

## Reports we do not verify

The SS-31 (PL-31SS) and NAD+ 500 mg scans are reports issued to other companies. They stay as they
are today, by owner decision (pending the owner's boss), with no lab and no Verify button.

## Adding a laboratory

Add it to `CoaLabId` and `COA_LABS` in `labs.ts` with its verification page and a `verifyUrl`. If the
lab has no stable per-report link, point `verifyUrl` at its search page rather than guessing one.
