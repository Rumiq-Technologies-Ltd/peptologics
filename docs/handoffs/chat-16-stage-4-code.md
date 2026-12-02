# Chat 16: Stage 4 code: admin on live, Resend removed

Model: **Sonnet**. Branch **`feature/stage-4-prod-dynamodb`** from the latest **`staging`** (`cb46f82` or later).

**Git rules (D43, ADR-041): no pull requests, no GitHub Actions.** Commit freely on your branch. When the whole work
item is done and `npm run verify` passes, **ask the owner before pushing**. After the owner confirms, run
`npm run verify` again and merge your branch into `staging` with **one** push (every push to `staging` starts an
Amplify build). Never push to `main`: the control chat promotes `staging` to `main` at the cutover. Docs-only
follow-ups carry `[skip-cd]`.

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D35, D42, D43), `docs/handoffs/stage-4-plan.md`,
ADR-035, ADR-037, ADR-038 in `docs/decisions.md`, `docs/admin.md`, `docs/deployment.md`,
`docs/coa-verification.md`, `src/lib/admin/enabled.ts` (+ test), `src/lib/env.ts` (+ test),
`src/lib/email/**`, `src/lib/resend/**`, `src/lib/ses/**`, `src/services/email.service.ts`,
`src/lib/errors/index.ts`, `src/lib/resilience/**`, `.env.example`.

**Naming rule (D23, D25):** the generic compound names behind PL3 and PL2 and their short forms must not appear
in code, tests, fixtures, docs, file names, or any blocklist. Use `pl3-*` / `pl2-*` slugs only.

**Real customer data:** never put order data in commits, tests, screenshots or logs.

**Give the owner a short plan first (files, risks, the one choice in step 2). Build only after approval.**

## Context (don't re-ask)

- Since 2026-12-01 12:30 live email runs on **SES** (owner verified Inbox and SPF/DKIM/DMARC PASS). Resend is
  being removed completely; the control chat deletes its DNS records and the owner closes the account.
- Stage 4 moves live from Supabase to DynamoDB `peptologics-prod` with a settings change and one build (control
  chat). The control chat creates the table, the production Cognito pool, the media bucket and CloudFront.
- **The Supabase code and `coaReports.ts` stay in this work item.** They are the rollback for the fallback window
  and are removed in a later work item.

## What to build

1. **Admin on production:** remove the `APP_ENV !== "production"` line in `isAdminEnabled` and update its test and
   the comment. The other conditions stay (3 Cognito settings + DynamoDB store), so live stays at 404 until the
   control chat sets them.
2. **Remove Resend:**
   - delete `src/lib/resend/` and its tests;
   - `src/lib/email/index.ts` sends through SES only;
   - `env.ts`: remove `RESEND_API_KEY` and the Resend branch of the email checks. **Choice for your plan:**
     (a) keep `INQUIRY_EMAIL_PROVIDER` accepting only `ses`, or (b) remove the variable and make SES implicit.
     Live has `INQUIRY_EMAIL_PROVIDER=ses` set today, so whichever you pick must not fail the live build with that
     value present (recommend (a) for that reason, or make (b) ignore the leftover variable);
   - `.env.example`, comments in `errors/index.ts`, `email.service.ts`, resilience tests: no "Resend" left except
     in historical ADR text;
   - remove the `resend` npm package if it is a dependency.
3. **Docs** (same push): CLAUDE.md (Email, Backend Services, Database status, COA line, env example),
   `deployment.md` (current-state table, email section), `admin.md` (production line), `coa-verification.md`,
   ADR-037 status "Done 2026-12-01", ADR-038 note "production gate removed (Stage 4)". Say what is still planned
   (the cutover date is set by the control chat) without inventing it.

## Out of scope

- AWS changes, Amplify settings, running scripts against `peptologics-prod` (control chat).
- Removing Supabase code, `supabase/`, `coaReports.ts` (later work item).

## Tests and checks

- `npm run verify` passes (typecheck, lint, format, tests, build). If the format check trips on the untracked
  `docs/handoffs/`, run `npx prettier --check --ignore-unknown $(git ls-files)` and report it.
- Unit tests: admin gate on production with all settings → enabled; without Cognito → disabled; env with
  `INQUIRY_EMAIL_PROVIDER=ses` and no `RESEND_API_KEY` passes in production mode.
- `grep -rni resend src .env.example package.json` returns nothing.
- After the push, on staging: home, a product page, `/lab-testing`, `/contact`, an inquiry, `/admin` sign-in.
  Staging email is off, so expect the "not configured" path, not a send.

## Report back

Commits, files changed, the step 2 choice, verify output, staging checks, anything the control chat must do in
AWS or Amplify.
