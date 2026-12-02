# Chat 08: Axiom COAs, and remove the old PL3 and PL2 names from everything

Model: **Sonnet**. Branch: **`feature/coa-verify-with-lab`** (continue the uncommitted work already there: `src/features/coa/`, `CoaLibrary.tsx`, `e2e/coa-library.spec.ts`, `docs/coa-verification.md`, and the 4 PDFs already copied into `public/coa/`). PR into **`staging`** (squash).

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D20–D30), `docs/coa-verification.md`, `src/features/coa/constants/coaVerification.ts`, `src/features/coa/constants/labs.ts`, `src/features/coa/components/VerifyWithLabDialog.tsx`, `supabase/seed.sql`.

Scope note: this is the small, near-term step. The larger record-page plan in `docs/handoffs/coa-verification-plan.md` (DynamoDB COA records, `/coa/[id]`, `/verify`) is **not** part of this chat.

This file never spells the old PL3 name on purpose. "The old name" means the generic compound name the PL3 rows' slugs carry today, and "the short form" means the 4-letter prefix printed before "-PL3" on the old vial. The same applies to PL2 (D25). The grep in step 4 finds all four.

**Give the owner a plan first. Build only after the owner approves it.**

## Decisions already made (owner, 2026-11-27): don't re-ask

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D20 | The 4 Axiom PDFs **replace** the current COAs of MOTS-c 10 mg, IPA 10 mg and Tesamorelin 20 mg, and give CJC/IPA 10 mg its first COA. Old COAs are **not** removed: the COA dialog gets a **"Previous certificate"** button next to "Open full size" (same style). It shows the older scan, headed as an earlier report with its own lot. It appears **only on a product with COAs from both testing labs** (Axiom and Bioviridian): today **IPA 10 mg** (Bioviridian COA9409) and **Tesamorelin 20 mg** (Bioviridian, lot 0771). Derive this from the config, not a hardcoded list. |
| D21 | "Verify with lab" opens the exact Axiom report: `https://axiomanalyticslab.com/verify?coa=<reportId>` (URL-encode the ID), in a new tab with `rel="noopener noreferrer"`. Keep "Copy code" as a backup.                                                                                                                                                                                                                                                                                                                                                                              |
| D22 | PL3 COAs are **external links only**: no scan, image or PDF of a PL3 report is shown or stored on the site. Clicking a PL3 COA opens a popup listing each lab report with: the lab name, the code with "Copy code" and a "Copied" confirmation, one line ("Paste this code on the lab's verification page to confirm this report"), and a "Verify with lab" button.                                                                                                                                                                                                                  |
| D23 | PL3 is the only name. The old name and the short form must not appear **anywhere**: site, code, comments, tests, docs, seed and migrations, file names, image or COA content. PL3 vial photos become the **placeholder** until new artwork arrives. Don't call this a trademark issue anywhere (it's a generic drug name; the owner's choice).                                                                                                                                                                                                                                       |
| D24 | Files that carry the old name or the short form, in their name or their content, are **deleted** from the repo (owner approved, 2026-11-27). They remain in git history. Don't rewrite history (force-push is forbidden).                                                                                                                                                                                                                                                                                                                                                            |
| D25 | **PL2 gets the same clean-up as PL3 (owner, 2026-11-27).** Every rule above for PL3 (D22, D23, D24) applies to PL2: its generic name and its 4-letter short form (printed before "-PL2" on the old vial) go from everything; slugs become `pl2-10mg` / `pl2-30mg`; vial photos become the placeholder; COAs are lab links only. **Elora keeps its name** (cleared with the client); its slug becomes `elora-5mg` and its image file is renamed to match, with a permanent redirect from the old slug (D26).                                                                          |
| D26 | **Old links (owner, 2026-11-27):** the old PL3, PL2 and Elora slugs **redirect permanently** to the new ones. The redirect entries in `next.config.ts` are the **only** place the old names may remain; list them as the approved exception. Nothing visible on the site shows them.                                                                                                                                                                                                                                                                                                 |
| D27 | **Other-company reports stay (interim).** The PL-31SS and NAD+ 500 mg reports were issued to other companies. They stay exactly as they are today, pending the owner's boss. Audit the site copy (`/lab-testing`, product pages, FAQ, metadata) for any sentence that claims every certificate is for a PeptoLogics lot, or that each product's purity is backed by its own certificate. **List those sentences with proposed neutral wording for the owner to approve; don't change them on your own.**                                                                             |
| D28 | **Don't touch `public/assets/`** (reference files, unused by the site), even where file names or contents carry the old PL3/PL2 names. This is an approved exception to D23–D25. List those files as kept on purpose.                                                                                                                                                                                                                                                                                                                                                                |
| D29 | Tesamorelin 20 mg's "Previous certificate" is labelled **"Previous certificate · 10 mg lot"** (Bioviridian COA9403, lot Tesa10-260101-054). Also fix the `seed.sql` comment that wrongly says that scan is lot 0771.                                                                                                                                                                                                                                                                                                                                                                 |
| D30 | PL2 10 mg and NAD+ 1000 mg have no COA and show none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## PL3 lab reports (checked by the owner on the labs' sites)

| Product   | New slug   | Lab         | Code                | Lot (as the lab prints it) | Purity |
| --------- | ---------- | ----------- | ------------------- | -------------------------- | ------ |
| PL3 10 mg | `pl3-10mg` | Axiom       | `AX-2026-3211-9CTJ` | `PLRT310-260101-035`       | 99.93% |
| PL3 30 mg | `pl3-30mg` | Axiom       | `AX-2026-4286-S5HS` | `PLRT310-260101-010`       | 99.53% |
| PL3 30 mg | `pl3-30mg` | Bioviridian | `COA9401`           | `PLRT3-260101-060`         | 99.76% |

Bioviridian has no per-report link. Its button opens `https://bioviridians.com/coa-search.html`, and the popup tells the customer to enter the code there. The PL3 10 mg Freedom Diagnostics report is dropped (it isn't our lot). The strengths match the product rows. Both labs' own pages print the old name. We can't change that, so say so in the PR notes, using the words "the compound's generic name" rather than spelling it.

## PL2 lab reports

| Product   | New slug   | Lab         | Code      | Notes                                                                                                                          |
| --------- | ---------- | ----------- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| PL2 30 mg | `pl2-30mg` | Bioviridian | `COA9402` | lot `PLTZ2-260101-052`, 99.73%. Link only (Bioviridian search page). No Axiom report exists (owner's Axiom portal, 2026-11-27) |
| PL2 10 mg | `pl2-10mg` | none        | —         | no COA exists; shows none                                                                                                      |

PL2's COAs are withheld today (`coa_url` null since 27 Sep 2026). Like PL3, they come back as links only.

## The 4 PDFs (already in `public/coa/`, named by report ID; don't edit them)

| File                    | Product (slug)                         | Lot                    | Purity                  |
| ----------------------- | -------------------------------------- | ---------------------- | ----------------------- |
| `AX-2026-1759-FVQU.pdf` | MOTS-c 10 mg (`mots-c-10mg`)           | `MOTSC10-260101-010`   | 99.51%                  |
| `AX-2026-3736-HDRU.pdf` | IPA 10 mg (`ipamorelin-10mg`)          | `IPA10-260201-010`     | 99.88%                  |
| `AX-2026-4139-WDN9.pdf` | Tesamorelin 20 mg (`tesamorelin-20mg`) | `TSM-260101-010`       | 99.9%                   |
| `AX-2026-4213-BER3.pdf` | CJC/IPA 10 mg (`cjc-ipa-10mg`)         | `CJC/IPA10-260101-022` | 99.78% (component mean) |

Keeping the lab's report ID as the file name is fine. It matches the code the customer sees.

## Work

1. **Lab config.** Add Axiom to `labs.ts` with its verify-URL builder (D21). Bioviridian keeps its search page. One typed config in `src/features/coa/` holds the lab, code and lot for each entry, so no codes live inside components. The config is keyed by scan file today, and PL3 has no file. Propose how link-only entries are keyed (for example by product slug) and how `/lab-testing` lists them. Keep it simple.
2. **PL3 popup (D22).** It must be an accessible dialog: Esc closes it, focus is trapped and then returned, it is labelled, and it works at phone width. Reuse `VerifyWithLabDialog` / `CopyButton` rather than writing a second dialog.
3. **The 4 PDFs (D20).** Today a COA opens as an image in a dialog via `next/image`, which can't show a PDF. **Propose** how a PDF opens (for example in a new tab). Each PDF also gets "Verify with lab". Add the "Previous certificate" button (D20).
4. **Remove the old name (D23, D24).** Run these from the repo root. The patterns are written so this file doesn't match itself:
   - Contents: `grep -rIinE 'r[e]tatrutide|(^|[^a-z])r[e]ta([^a-z]|$)|r[e]ta[-_]|t[i]rzepatide|(^|[^a-z])t[i]rz([^a-z]|$)|t[i]rz[-_]' --exclude-dir={node_modules,.next,.git,test-results,playwright-report} .`
   - File names: `find . \( -iname '*r[e]ta*' -o -iname '*t[i]rz*' \) -not -path './node_modules/*' -not -path './.git/*' -not -path './.next/*'`

   Then:
   - Replace the old name with PL3 in copy, product data, seed, slugs, alt text, metadata, structured data, sitemap, tests, comments and docs. Rewrite historical comments in `seed.sql` and the docs without the name (for example "PL3 was renamed from its generic name on 27 Aug 2026").
   - Don't touch words that only contain those letters (retail, interpret, secretary). List what you skipped.
   - Delete (D24): the 2 PL3 vial photos in `public/products/`, the 2 PL3 COA scans in `public/coa/`, and ~~the 2 files in `public/assets/`~~ (no: D28 keeps `public/assets/` untouched). That leaves 4 files; confirm them with the `find`. Make sure nothing still references them.
   - Same for PL2: delete its 2 vial photos in `public/products/`, and its COA scan in `public/coa/` (3 files; `public/assets/` stays, D28).
   - Also rewrite `docs/decisions.md` line ~897, which names both compounds, without the names.
   - `docs/handoffs/` is local and must not be committed.

5. **Slugs (D26).** Use `pl3-10mg`, `pl3-30mg`, `pl2-10mg`, `pl2-30mg` and `elora-5mg`, with permanent redirects from each old slug in `next.config.ts`, following the existing redirect entries. Those redirect lines are the one approved exception to D23/D25. Check that carts already saved in a customer's browser with an old slug or id still load, and that past orders are unaffected.
6. **Database. Do not touch any database directly.**
   - **Production (Supabase):** write a new migration that updates the two PL3 rows and the two PL2 rows (slug, `image_url` to the placeholder, `coa_url` to none) and the `coa_url` of the 4 PDF products.
   - **Existing migrations:** files that are already applied may contain the old name and can't be edited. List them and propose a fix. For example, the owner accepts them as history, or they are squashed once Stage 4 retires Supabase.
   - **Staging (DynamoDB `peptologics-staging`):** the **control chat** makes the item changes. List the exact changes in your report: keys, attributes, and the slug index item `GSI2PK`.
   - **Migration script:** say whether `scripts/migrate-supabase-to-dynamodb.ts` needs a change.
   - **Past orders:** order rows may store the old name as the product name at the time of ordering. Report it; don't change it.
7. **Finish** with the grep showing zero matches, plus a list of anything left on purpose and why. Expected: only the redirect lines (D26), `public/assets/` (D28), and anything the owner approves in step 6.
8. **Checks:**
   - Unit tests: config entries resolve, the URL is encoded, the dialog's keyboard behaviour, the two-lab rule.
   - The e2e COA spec.
   - `npm run typecheck`, `npm run lint`, `npm run build`.
   - Mobile and desktop screenshots.
   - Update `docs/coa-verification.md`.

## Report back

Use the report-back template in `00-README.md`. Include:

- the PR link
- the grep output
- the deleted files
- the DynamoDB item changes for the control chat
- the migration file name
- the open questions from step 6

## Follow-up 2: one COA popup that adapts to each report (D31, owner, 2026-11-27)

Branch from the latest `staging` (it has #72 and #73). One small PR into `staging` (squash). Plan first only if something below is unclear; otherwise build.

**Problem:** for a hosted scan, the lab facts and "Verify with lab" sit below the full-height scan, so the customer must scroll past the whole certificate to find them. Link-only products use a different layout.

**Target:** every COA opens the same dialog frame. What appears is derived from `COA_ENTRIES`, with no per-product code.

1. **Header (always):** title + description as today. A **"Verify with lab"** button sits **top right, beside the close ✕**, when the current view has **exactly one verifiable report** (hosted scan, hosted PDF, link-only with one lab, and the "Previous certificate" view, which shows its own lab). On narrow screens it collapses to a shield icon with the visible label "Verify" (accessible name still "Verify with lab, <lab>, opens in a new tab"). Same URLs and `rel` as today.
2. **Facts strip (above any scan):** lab name, lot, purity, the code with "Copy code" and the one-line instruction. Keep each lab's warning text (Bioviridian's fraud warning, the "lab's own record is the authority" line).
3. **Body:** the scan image (hosted scans only), then the action row: "Open full size" / "Open PDF", "Previous certificate" where `getPreviousReport` allows it, and "Back to current certificate" in the previous view.
4. **Two or more reports (PL3 30 mg):** no header button. One facts strip per lab, each with its own "Verify with lab" button, as today.
5. **No verifiable report (PL-31SS, NAD+ 500 mg, D27):** no Verify button anywhere, scan as today.
6. Keep: Esc, focus trap, focus returns to the "View COA" row button, the sticky header, no horizontal scroll at 375 px.

**Tests:** a unit test per row of the table below (which button shows where), plus the existing dialog keyboard tests. `npm run verify`, screenshots at desktop and 375 px.

| COA type             | Header button   | Body                                      |
| -------------------- | --------------- | ----------------------------------------- |
| Hosted scan          | Verify with lab | facts → scan → Open full size             |
| Hosted PDF           | Verify with lab | facts → Open PDF (+ Previous certificate) |
| Link-only, one lab   | Verify with lab | facts only                                |
| Link-only, two labs  | none            | one facts strip + Verify per lab          |
| Other-company report | none            | scan as today                             |

Report back with the PR link, using the template.
