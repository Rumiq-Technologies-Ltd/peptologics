# Chat 15: Admin (CMS), Phase 4: Lab reports (COAs)

Model: **Sonnet**. Branch **`feature/admin-lab-reports`** from the latest **`staging`** (it must include PR #86, `717c0b1`). One PR into `staging` (squash). Don't merge it yourself: the control chat merges. Live only after Stage 4 (D35).

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D15–D27, D30, D31, D35, D37, D41, **D42**), `docs/coa-verification.md`, `docs/admin.md`, ADR-038, ADR-039, `src/features/coa/**`, `src/features/products/components/CoaLibrary.tsx`, `src/app/(site)/lab-testing/page.tsx`, `src/features/admin/**` (Phase 2 products and Phase 3 orders are the patterns), `src/lib/admin/*`, `src/lib/dynamodb/entities.ts`, `src/features/admin/products/services/productImage.service.ts` (the upload flow to copy), `scripts/migrate-supabase-to-dynamodb.ts`.

**Naming rule (D23, D25):** the generic compound names behind PL3 and PL2 and their short forms must not appear in code, tests, fixtures, docs, file names, or any blocklist. Use `pl3-*` / `pl2-*` slugs only.

**Give the owner a plan first (files, data changes, AWS needs, risks). Build only after approval.**

## Decisions (owner, 2026-11-29, D42): don't re-ask

- **Who: the Owner only.** Lab reports are an Owner-only area; this differs from products and orders, where Editors have access.
  - Pages use `requireAdmin({ role: "owner" })`; every action uses `requireAdmin({ role: "owner", mutating: true })`.
  - "Lab reports" in the nav and its home card get `minRole: "owner"`, so Editors don't see them.
  - An Editor opening the URL gets the same answer as for any other Owner-only page.
  - The Owner can add any report type, including one with no lab verification (an "other company's report", like PL-31SS and NAD+ 500 mg today, D27).
  - Test that an Editor is refused on every page and action.
- **Where COAs come from:**
  - **DynamoDB mode** (staging, dev, and production after Stage 4): `/lab-testing` reads COAs from DynamoDB.
  - **Supabase mode** (production today): `/lab-testing` keeps reading `coaReports.ts` exactly as it does now. Don't add a Supabase table.
  - Same switch as the rest of the site: `INQUIRY_DATA_STORE`. `coaReports.ts` stays as the Supabase-mode source and as the seed for DynamoDB. It is deleted at Stage 4, not in this PR.
  - Update `CLAUDE.md`'s "single source of truth" line and `docs/coa-verification.md` to say this.
- **Files:**
  - New uploads go to the private media bucket under **`coa/<uuid>.<ext>`** and are served through the existing CloudFront distribution. Use the same upload flow as product images: presigned PUT to `uploads/`, then server checks, then move.
  - **PDF:** check that it starts with `%PDF-`, is under **10 MB** and has content type `application/pdf`. Store it unchanged; don't re-encode it.
  - **Images (JPEG/PNG/WebP):** re-encode to WebP with sharp, as for product photos (max 20 MB in, 4000 px on the longest side).
  - Reject everything else.
  - The **15 existing files stay in `public/coa/`**. A report's file is either a site path (`/coa/...`, existing ones only) or a media URL (new uploads). Validate both the way `isProductImageReference` does.
- **What staff can do per product:**
  - Add a current report: lab, report code, lot, purity, and optionally a file. No file = link-only, as PL3/PL2 are today.
  - Edit a report's lot, purity or file.
  - Archive a report (soft delete with restore; no hard delete, D37 spirit).
  - Choose which archived report shows as the **"Previous certificate"**, only where today's rule allows it (`getPreviousReport()`: all files hosted, and reports from both labs), with its button label.
- **Rules the admin must enforce (from D18–D31 and `coa-verification.md`):**
  - **Report codes match the lab's format.** Axiom codes look like `AX-2026-1759-FVQU`; Bioviridian codes look like `COA9409`. Write the two patterns and test them against every code in `coaReports.ts`.
  - **The code is stored exactly as typed**, apart from trimming spaces.
  - **Purity is shown as the lab states it,** for example "99.88%": accept 0–100 with up to 2 decimals plus `%`.
  - **The word "accredited" and ISO/IEC 17025 claims are refused** in any text field. The existing build test stays.
  - **Labs stay fixed in code** (`labs.ts`): staff pick from Axiom and Bioviridian. Adding a lab is a code change.
  - **PL3 and PL2 reports are link-only:** refuse a file on any `pl3-*` / `pl2-*` product (D22, D25).
  - **One report per product per lab code:** the same lab code can't be added twice to one product.
  - **Reports attach to an existing product** (by product id; show the product name and slug). Archived products can still hold reports but don't appear on `/lab-testing`.
- **Seed:** a script copies every entry in `coaReports.ts` into DynamoDB unchanged, keeping existing files as `/coa/...` paths. It defaults to `--dry-run`, applies with `--apply`, refuses `prod` tables without `--allow-prod`, and is safe to repeat (skips what exists). **The control chat runs it on staging and dev after the merge.** Stage 4 runs it on prod. After seeding, `/lab-testing` on staging must look identical to today: same products, order, dialogs, Verify buttons and "Previous certificate".
- **Audit:** `coa_report_added`, `coa_report_updated` (changed fields, from → to), `coa_report_archived`, `coa_report_restored`, `coa_previous_set`. Each write and its audit item go in one `TransactWriteItems`.
- **Shared commit helper (promised in Phase 3):** this is the third use of the transaction-commit pattern. Extract one helper (for example `src/features/admin/services/adminCommit.ts`), use it here, and move products and orders onto it **with no behaviour change**. Their existing tests must pass unchanged, apart from imports.
- **Refresh:** `/lab-testing` keeps `revalidate = 60`, so changes show within about a minute. Don't add a rebuild webhook (D39).
- **Out of scope:** changing what COAs are shown today (D27 stays until the boss answers), the purity claim copy, a lab editor, bulk upload, OCR of PDFs, and showing COAs on product pages.

## What to build

1. **Data** (through `entities.ts`):
   - a COA report item under its product (for example `PK=PRODUCT#<id>`, `SK=COA#<reportUuid>`) with `lab_id`, `report_code` (null when unverified), `lot`, `purity`, `file`, `role` (`current` | `previous` | `archived`), `previous_label`, `version`, `deleted_at` and timestamps;
   - a way for `/lab-testing` to read every report in **one or two Queries**. Propose the index in the plan, for example a sparse `GSI1PK=COAS`. **No Scan in app code.**
   - Keep `scripts/migrate-supabase-to-dynamodb.ts` valid. COAs aren't in Supabase, so the seed script covers them.
2. **A repository behind an interface** with a DynamoDB implementation and a code-file implementation (wrapping `coaReports.ts`), picked by `INQUIRY_DATA_STORE`. `CoaLibrary` gets the same shape from both, and its rendering doesn't change.
3. **Admin pages:**
   - `/admin/lab-reports`: products with their current report count, lab(s), and a "no COA" flag. Filter "no COA".
   - `/admin/lab-reports/[productId]`: the product's current, previous and archived reports, the add/edit form with an upload, and archive/restore and set-previous with confirm dialogs.
   - Use the optimistic lock (`version`) as in Phases 2 and 3: "This changed since you opened it. Reload."
   - Include loading.tsx, error.tsx, not-found, and empty states.
   - Add a home page card ("N products without a lab report") and flip "Lab reports" to available in the nav.
4. **CSP / next.config:** allow the media origin for the PDF link and image if not already allowed. PDFs open in a new tab, as today.

## AWS needs (tell the control chat in the plan; it makes the change after owner approval)

- The staging compute role `peptologics-amplify-compute-staging` today allows Put/Get on `uploads/*` and `products/*`. It needs **Put/Get on `coa/*`**.
- The staging and dev bucket policies allow CloudFront `GetObject` on `products/*` only. They need **`coa/*`** added.
- Also say if you need anything else. No new env vars are expected: reuse `NEXT_PUBLIC_MEDIA_*`.

## Tests and checks

- **Unit:** the lab code patterns (against every code in `coaReports.ts`), purity format, the "accredited" refusal, the PL3/PL2 no-file rule, Editor refused on every page and action, the previous-certificate rule, the version conflict, audit payloads, the seed mapping (every entry round-trips to the same `CoaLibrary` shape), the PDF/image checks, and the shared commit helper.
- **Component:** the list filter, the empty state, the add/edit form errors, the confirm dialogs, keyboard and 375 px.
- **e2e:** signed out, `/admin/lab-reports` and a detail URL redirect to sign-in. The existing `/lab-testing` e2e still passes.
- `npm run verify`, plus desktop and 375 px screenshots with made-up data.

## Report back

Use the template in `00-README.md`. Include the PR link, the data changes, the AWS needs, the seed command, and anything not verified. After the merge, the control chat:

1. makes the AWS changes;
2. runs the seed (dry run first);
3. checks `/lab-testing` on staging against live;
4. tests the admin with the Owner account.
