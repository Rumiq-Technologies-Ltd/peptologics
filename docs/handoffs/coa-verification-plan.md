# COA verification: implementation plan (for owner approval)

Status: **plan only, nothing built.** Branch from `staging`. Release to production only after the Stage 4 database switch.

Inputs: owner decisions D18 (≥ 99% purity rule, peptides only) and D19 (NAD+ 500 mg COA kept, labelled "previous 500 mg lot"); lab research by the control chat; the two reference COAs (Axiom, Bioviridian).

## 1. What the customer gets

1. **Product page:** a "Lab results" block with the lot, test date, issuing lab, the lab's measured purity, a link to the full record, and a **Verify with the issuing lab** link.
2. **`/coa/<report ID>`:** the full record. The first thing on the page is a prominent **Verify with the issuing lab** panel (Bioviridian warns that fake COAs using its name circulate). Below it: lot, dates, methods, a results table, the lab's chromatograms, the original report scan, the record's own link, download and print, and a version history.
3. **`/verify`:** type the report ID printed on the lab's COA. Found: go to the record. Not found: plain message, "check the ID or contact us".
4. **`/lab-testing`:** the existing certificate list, extended with lot, lab and date, linking to each record. The scan dialog stays.

## 2. Design decisions (owner answered: A lab's own ID · B repo · C `peptide` only · D yes · E yes · F no)

| #   | Decision                                                              | Recommendation                                                                                                                                                                                                                           | Alternative                                                                                                          |
| --- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A   | What is the public report ID?                                         | **The lab's own ID** (`AX-2026-4139-WDN9`, `COA9405`). The number the customer sees on the lab's document is the number they type. No second ID to explain.                                                                              | Our own `PL-COA-xxxx` numbers, mapped to the lab's. More to maintain, and a customer has two numbers to compare.     |
| B   | Where do scans and chromatograms live?                                | **In the repo under `public/coa/<ID>/`**, as today. No AWS work. Needs a deploy per new COA.                                                                                                                                             | S3 + CloudFront. Only worth it if non-developers must publish without a PR; fold it into the queued admin page (D4). |
| C   | Does a ≥ 99% rule apply to blends and the `cosmetic` category?        | **Decided: only `category = peptide`.** One constant, `PURITY_RULE_CATEGORIES = ["peptide"]`. Blends and cosmetic items state no rule and are not blocked at publish.                                                                    | —                                                                                                                    |
| D   | Block publishing a peptide report whose measured purity is below 99%? | **Yes.** The publish script refuses and explains. It follows from "nothing below 99% is sold"; a below-99 report on the site would contradict the site's own rule.                                                                       | Warn only.                                                                                                           |
| E   | Index COA record pages in search?                                     | **`noindex, follow`**, and keep them out of the sitemap. A withdrawn or superseded record should never rank. `/verify` is indexable.                                                                                                     | Index active ones.                                                                                                   |
| F   | New dependency (`qrcode`)                                             | **Decided: no.** No new dependency, so the app generates no QR code. The record page shows its own short link instead, and the print view shows the URL as text. A QR for a printed insert can be made outside the app from `/coa/<ID>`. | Hand-rolled QR encoder: rejected, too easy to get subtly wrong.                                                      |

## 3. Data model (DynamoDB, existing single table, no new indexes)

Follows `src/lib/dynamodb/entities.ts`: snake_case attributes, null = absent, builders shared by the app and the script.

**One immutable item per version of a report.** An amendment, a withdrawal and a supersession each write a new version. Nothing is overwritten, so the history is the data.

| Item               | PK                | SK                      | Index keys                                                                       |
| ------------------ | ----------------- | ----------------------- | -------------------------------------------------------------------------------- |
| COA report version | `COA#<report_id>` | `V#<version, 4 digits>` | **Current version only:** `GSI1PK=COA_CURRENT`, `GSI1SK=<issued_on>#<report_id>` |

- The current-version marker uses the sparse-index trick already used for open notifications (GSI3). Publishing a new version is a `TransactWriteItems`: put the new version with the index keys, and `REMOVE GSI1PK, GSI1SK` on the previous one.
- `PutItem` carries `attribute_not_exists(PK) AND attribute_not_exists(SK)`, so a report ID can never be silently overwritten, and a version number can never be reused.
- Reads:
  - one report: `Query PK=COA#<id>`, newest first, `Limit 1` for the current version, full result for the history;
  - the library and "latest for a product": `Query GSI1PK=COA_CURRENT`, then filter in code (same approach as ADR-036; dozens of items). Lists use a projection that leaves out the results and chromatogram attributes.

**Attributes**

| Attribute                                    | Notes                                                                                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `entity`                                     | `coa_report_version`                                                                                                                         |
| `report_id`                                  | Normalised: trimmed, uppercase. The lab's own ID.                                                                                            |
| `version`                                    | Integer from 1                                                                                                                               |
| `status`                                     | `active`, `withdrawn` or `superseded`                                                                                                        |
| `superseded_by`                              | A report ID. Required when `status = superseded`                                                                                             |
| `change_note`                                | Required for version > 1, and for any non-active status. Shown publicly.                                                                     |
| `lab_id`                                     | `axiom` or `bioviridian` (registry in code, section 5)                                                                                       |
| `lab_verification_code`                      | Optional (Axiom prints one: `7B6C-F0A5-619D`)                                                                                                |
| `product_id`                                 | The product the report is shown on                                                                                                           |
| `compound_name`                              | As printed on the report                                                                                                                     |
| `lot_number`                                 | e.g. `TSM-260101-010`                                                                                                                        |
| `tested_strength_mg`, `tested_strength_unit` | What the lab tested. If it differs from the product's strength, the UI shows **"Previous {n} mg lot"** (D19, NAD+). Computed, not free text. |
| `sample_received_on`, `issued_on`            | ISO dates                                                                                                                                    |
| `purity_percent`                             | Number, 0 to 100. **Entered from the lab report, never computed.**                                                                           |
| `net_content_mg`                             | Optional number, from the report                                                                                                             |
| `results`                                    | List of `{ test, method, specification, result, outcome }`. `outcome` is `met`, `not_met` or `not_applicable`.                               |
| `chromatograms`                              | List of `{ path, caption, alt }`                                                                                                             |
| `scan_path`                                  | The lab's original report, `/coa/<ID>/report.webp`                                                                                           |
| `created_at`, `updated_at`                   | UTC, set by the database layer                                                                                                               |

## 4. Files

**New, under `src/features/coa/`**

- `types/coa.ts`
- `constants/labs.ts`: lab registry (section 5)
- `validation/coaReport.schema.ts`: Zod, shared by the script and the mapper. Enforces: ID format per lab, dates, purity 0–100, path patterns, `superseded_by` and `change_note` rules, the purity rule (decision D).
- `utils/normalizeReportId.ts`
- `mappers/coa.mappers.ts`
- `services/coa.repository.ts` (interface, plus a no-op repository when `INQUIRY_DATA_STORE=supabase`, so the code is inert until the switch, like the other DynamoDB code), `coa.repository.dynamodb.ts`, `coa.service.ts` (`getReport`, `getHistory`, `listCurrent`, `getForProduct`, `verify`)
- `components/`: `CoaRecord`, `CoaResultsTable`, `VerifyWithLabPanel`, `CoaStatusBanner`, `CoaVersionHistory`, `CopyLinkButton`, `PrintButton` (with `CopyLinkButton`, the only client components), `VerifyForm`, `ProductLabResults`

**New, elsewhere**

- `src/app/verify/page.tsx`, `src/app/coa/[reportId]/page.tsx` (with `not-found.tsx` and `error.tsx`)
- `scripts/coa.ts`: publish, withdraw, supersede (section 6)
- `docs/coa-publishing.md`; new ADR-038 in `docs/decisions.md`

**Modified**

- `src/lib/dynamodb/entities.ts`: `keys.coaVersion`, `COA_CURRENT_PARTITION`, `buildCoaVersionItem`
- `src/services/container.ts`: wire the COA repository and service
- `src/constants/routes.ts`: `verify`, `coa(id)`; `/verify` added to the sitemap list
- `src/app/products/[slug]/page.tsx`: `ProductLabResults` section
- `src/features/products/components/CoaLibrary.tsx` and `src/app/lab-testing/page.tsx`: library reads reports (falls back to the legacy `coa_url` for any product with no report yet); purity copy changes (section 7)
- `docs/database.md`, `docs/architecture.md`, `docs/tasks.md`. No `package.json` change.

## 5. Lab registry (`constants/labs.ts`)

Code, not database: there are two labs and the links are reviewed like code.

| Lab                      | Verify page                                | How the customer is told to verify                                                                                                                                                                                                     |
| ------------------------ | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Axiom Analytics Labs LLC | `https://axiomanalyticslab.com/verify`     | "Enter this report ID" (with a copy button). **No deep link until proven:** the per-report URL pattern is unconfirmed. Open `/verify` with the real ID `AX-2026-4139-WDN9`, read the resulting URL, and only then add `reportUrl(id)`. |
| Bioviridian              | `https://bioviridians.com/coa-search.html` | "Enter code `COA9405`" (no per-report link exists).                                                                                                                                                                                    |

Both entries carry the lab's name and a one-line fraud warning. Neither entry says anything about accreditation.

## 6. How COAs get entered

1. Put the lab's files in `public/coa/<REPORT_ID>/`: `report.webp` plus chromatograms.
2. Write `data/coa/<REPORT_ID>.json` with every field above, copied from the lab report.
3. Open a PR into `staging` (the PR is the review and the audit trail). After it deploys:
4. `node scripts/coa.ts publish data/coa/<ID>.json --table peptologics-staging`
   - **Dry run by default.** It validates, then prints a table of what it would write for a human to compare against the lab report. `--apply` writes.
   - If the report ID already exists and the content differs, it writes **version + 1** and asks for `change_note`.
   - Files first, data second, so a record never points at an image that is not deployed yet.
5. Withdraw or supersede: `scripts/coa.ts withdraw <ID> --reason "..."` and `supersede <ID> --by <NEW_ID> --reason "..."`. Each writes a new version.
6. The script then calls the existing `POST /api/revalidate` for the product page and `/lab-testing` (needs `REVALIDATE_SECRET`).
7. Production: the same command with `--allow-prod`, run by the control chat, as with the migration script.

**Record pages are rendered dynamically on every request, not cached.** A withdrawal must take effect immediately; an hour-stale "active" certificate is the one failure this feature cannot have. It costs one DynamoDB read per view. The product page and the library stay on the one-hour cache and are refreshed in step 6.

## 7. Copy and compliance

- Record page, always visible: "This page is PeptoLogics' published copy of a report issued by {lab}. The issuing lab's own record is the authority. Verify there." and "This result applies only to the lot it identifies."
- Never claim accreditation. A unit test fails the build if COA copy contains "accredited" or "ISO".
- **D18 forces a copy change.** `lab-testing/page.tsx` currently says "We do not publish a headline purity figure", and its header comment says no purity percentage is quoted anywhere. Both are replaced: the site states the ≥ 99% rule for peptides (per decision C), and the record shows the lab's measured purity as evidence. The ADR records that this supersedes the earlier no-percentage stance.
- A result is called "met specification", not "pass/safe/sterile", with Axiom's own caveat in spirit: it does not speak to safety or suitability for use.

## 8. Tests

- Unit: `normalizeReportId`; Zod schema (each rule, including purity < 99 on a peptide, and non-peptide exemption); entity builders and keys; mappers; service rules (which report a product shows, the "previous lot" badge, withdrawn and superseded handling); DynamoDB repository with `aws-sdk-client-mock`, same pattern as `product.repository.dynamodb.test.ts`, including the version-conflict and sparse-index transaction; copy test (no accreditation claims).
- E2E (Playwright), against fixture reports with obviously fake IDs (`TEST-0001`) seeded to `peptologics-dev` only: verify hit and miss; record page shows the verify-with-lab panel above the results; withdrawn banner; superseded banner and link; product-page block and the "previous 500 mg lot" badge; library links; keyboard path through `/verify`; print stylesheet shows the record's URL as text.
- Existing `e2e/coa-library.spec.ts` keeps passing through the legacy fallback until the backfill is done.

## 9. Delivery order (each a small PR into `staging`)

1. Data layer: entity keys, types, schema, repository, service, container wiring, tests, `docs/database.md`.
2. Publish script, fixtures for the dev table, `docs/coa-publishing.md`.
3. `/coa/[reportId]`, `/verify`, components, tests.
4. Product-page block, library extension, `/lab-testing` copy change, sitemap, ADR-038.
5. **Backfill the 14 existing scans** (data work): each report's ID, lot, dates and results transcribed from the scan and **verified by a person against the lab's own record** before `--apply`. NAD+ per D19.
6. Staging soak, then release with the Stage 4 switch.

## 10. Risks

- **A mistyped result is the main risk.** Mitigations: dry-run table, a second person compares it to the lab report, the original scan is shown beside the data, and the page states that the lab's record controls.
- **Decision F narrows the approved scope:** the original scope listed QR codes. Without a dependency the app draws none. The labs' own COAs already carry their own QR codes (Axiom's points at Axiom's verify page), and a QR on our record page would only link to the page the visitor is already on. If a QR is wanted later (for example on an insert), it can be generated outside the app from `/coa/<ID>`, or the owner can reopen decision F.
- **Visitors arriving from any link hit the disclaimer gate first.** That is existing behaviour for every page; leaving it.
- **Printed vial labels cannot carry a per-report QR:** the label is printed before the lab issues the report. A label QR would need a lot-based URL. Out of scope (it is lot lookup); noted for the owner.
- **Verify-page abuse:** lookups are one cheap read. The existing rate limiter is inquiry-specific, so I am not reusing it; a CloudFront/WAF rule is the place if it ever matters.
- **Axiom deep link unverified** (section 5), and Axiom's own FAQ and pricing page contradict each other on which panel includes endotoxin and heavy metals, so we only display what is on the report, never a panel's marketing list.

## 11. For the control chat (AWS)

1. **No new tables, indexes, buckets, or Amplify variables.** The feature uses `GSI1` and the existing table. The app role's current actions (`GetItem`, `PutItem`, `UpdateItem`, `Query`, `TransactWriteItems`, `ConditionCheckItem`) already cover it. Please confirm the **staging and prod roles match** that list.
2. **A way to run the publish script against `peptologics-staging` and `peptologics-prod`.** Either the control chat runs it (as with the migration script), or a publisher role/profile limited to `COA#*` keys using the `dynamodb:LeadingKeys` condition. The dev profile should keep covering `peptologics-dev` for fixtures.
3. **Confirm point-in-time recovery** is on for the staging and prod tables. Versions are immutable but a deletion by mistake would not be recoverable otherwise. Please state the cost before enabling, per the AWS approval rule.
4. **Not requested:** S3 or CloudFront (decision B), unless the owner picks the alternative.
