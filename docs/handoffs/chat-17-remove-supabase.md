# Chat 17: Stage 4 Part E: remove Supabase (DynamoDB only)

Model: **Sonnet**. Branch **`feature/remove-supabase`** from the latest **`staging`** (`620ff0c` or later).

**Git rules (D43, ADR-041): no pull requests, no GitHub Actions.** Commit freely on your branch. When the whole work
item is done and `npm run verify` passes, **ask the owner before pushing**. After the owner confirms, run
`npm run verify` again and merge your branch into `staging` with **one** push. Never push to `main`: the control
chat promotes `staging` to `main`. Docs-only follow-ups carry `[skip-cd]`.

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D35, D42, D43, D44, D45),
`docs/handoffs/stage-4-plan.md` (Part E), ADR-035 in `docs/decisions.md`, `docs/database.md`,
`docs/database-supabase-legacy.md`, `docs/deployment.md`, `docs/coa-verification.md`, `src/lib/data-store.ts`,
`src/lib/env.ts` (+ test), `src/services/container.ts`, every `*.repository.ts` that has a Supabase variant,
`src/features/coa/**`, `next.config.ts`, `eslint.config.mjs`, `vitest.config.mts`, `package.json`.

**Naming rule (D23, D25):** the generic compound names behind PL3 and PL2 and their short forms must not appear
in code, tests, fixtures, docs, file names, or any blocklist. Use `pl3-*` / `pl2-*` slugs only. The redirect lines in
`next.config.ts` stay exactly as they are.

**Real customer data:** never put order data in commits, tests, screenshots or logs.

**Give the owner a short plan first (files, risks, the one choice below). Build only after approval.**

## Context (don't re-ask)

- Since 2026-12-02 04:50 UTC live runs on DynamoDB `peptologics-prod`; staging on `peptologics-staging`; local
  machines on `peptologics-dev` (`.env.local` already has `INQUIRY_DATA_STORE=dynamodb`).
- The control chat double-checked every Supabase row against `peptologics-prod` (0 missing) and saved a full
  local backup. All three tables already hold their catalog and lab reports.
- Product images are files in `public/` or the media CDN; **nothing is served from Supabase Storage** (it has no
  buckets).
- After this work item reaches live, the owner deletes the Supabase project. There is no Supabase fallback after
  that; DynamoDB has point-in-time recovery and deletion protection.

## What to build

1. **One data store.** Remove the Supabase repositories (products, orders, notifications, rate limit, COA) and
   `src/lib/supabase/`, so every service uses the DynamoDB repository. Simplify `src/services/container.ts`,
   `src/lib/data-store.ts`, the admin containers and `isAdminEnabled` accordingly.
   **Choice for your plan:** (a) keep `INQUIRY_DATA_STORE` accepting only `dynamodb` (default `dynamodb`), or
   (b) remove it. Live and staging both have `INQUIRY_DATA_STORE=dynamodb` set, so neither choice may fail a build
   with that value present (same reasoning as `INQUIRY_EMAIL_PROVIDER` in Chat 16; (a) recommended).
   `DYNAMODB_TABLE_NAME` becomes required where it is optional today; say how a missing value fails.
2. **`env.ts`:** remove `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and the rules that use them.
   A leftover `SUPABASE_*` value must be ignored, not fail (test it).
3. **COAs:** remove `src/features/coa/constants/coaReports.ts` as a data source. DynamoDB is the only source
   (`/lab-testing` and the admin). Anything other files still need from it (types, lab names, rules) moves to a
   small, well-named file; no report data stays in code.
4. **Remove one-time tooling:** `scripts/migrate-supabase-to-dynamodb.ts`, `scripts/seed-coa-reports.ts` and
   `coaSeed*` if only the seed uses them (all three tables are already seeded; git history keeps them),
   `supabase/` (migrations, `seed.sql`, `config.toml`), `src/types/database.types.ts`, the `db:*` npm scripts, and
   the `@supabase/supabase-js` and `supabase` packages (`package-lock.json` updated by npm).
5. **Config:** the Supabase image pattern in `next.config.ts`, the Supabase rules in `eslint.config.mjs`
   (keep the layering rule, pointing at the DynamoDB client instead), `vitest.config.mts` comments, `e2e/helpers.ts`
   comments, `.env.example`, the switched-off `.github/workflows/ci.yml` env lines.
6. **Docs (same push):** CLAUDE.md (Overview COA rule, Database, Backend Services, the "Database & Supabase
   Standards" section rewritten for DynamoDB without inventing rules, env example, Supabase deployment section,
   build-spec prefix list without `SUPABASE_`), `README.md`, `docs/database.md`, `docs/deployment.md`,
   `docs/architecture.md`, `docs/coa-verification.md`, `docs/admin.md`, `docs/testing.md`, `docs/instructions.md`,
   ADR-035 status "Done 2026-12-02 (Stage 4)". Mark `docs/database-supabase-legacy.md` as historical (or remove it;
   say which). Historical ADR and `docs/tasks.md` text stays.

## Out of scope

- AWS changes, Amplify settings, the build spec, deleting the Supabase project (control chat and owner).
- Any behaviour change to the site, the forms or the admin.

## Tests and checks

- `npm run verify` passes. If the format check trips on the untracked `docs/handoffs/`, run
  `npx prettier --check --ignore-unknown $(git ls-files)` and report it.
- Unit tests: env with `INQUIRY_DATA_STORE=dynamodb`, `DYNAMODB_TABLE_NAME` and leftover `SUPABASE_*` passes in
  production mode; missing table name fails; admin gate still needs the 3 Cognito settings.
- `git grep -il supabase -- src scripts e2e package.json next.config.ts eslint.config.mjs vitest.config.mts .env.example`
  returns nothing. Remaining mentions only in historical docs text.
- After the push, on staging: home, `/products`, a product page, `/lab-testing` (count the "View COA" buttons and
  report the number), `/contact`, an inquiry (placeholder `@example.com` address), `/api/health`, `/admin`
  redirects to the staging sign-in. Staging email is off: the contact form's 500 is expected.

## Report back

Commits, files changed (and lines removed), the choice in step 1, verify output, staging checks, and anything
the control chat must do in Amplify (expected: remove `SUPABASE_*` from `main` and `SUPABASE_` from the build spec).
