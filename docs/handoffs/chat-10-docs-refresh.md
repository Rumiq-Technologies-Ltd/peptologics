# Chat 10: Docs refresh (no Vercel, no WhatsApp, current state)

Model: **Sonnet**. Branch **`docs/refresh-current-state`** from the latest **`staging`**. One PR into `staging` (squash). Don't merge it yourself: the control chat merges. **Docs only. No code changes.**

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (decisions D1–D34, the AWS state log), `docs/deployment.md`, `docs/decisions.md`, `docs/tasks.md`, `README.md`, `docs/api.md`, `docs/coa-verification.md`.

**Give the owner a short plan first (files, and how many mentions each), then build after approval.**

## Decisions (owner, 2026-11-27, D34): don't re-ask

| #   | Decision                                                                                                                                                                                                                                                                                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **No "Vercel" anywhere in committed files.** In `docs/decisions.md`, rewrite historical ADR text to say **"the previous host"** (or similar), keeping each decision's meaning and history. Don't delete ADRs. Env names like `VERCEL_ENV` become "the previous host's environment flag" (ADR-032 still explains that `APP_ENV` replaced it). |
| 2   | **Remove WhatsApp leftovers** (it was dropped, ADR-023): `CLAUDE.md` (≈11), `README.md`, `docs/deployment.md`, `docs/decisions.md`, `docs/instructions.md`, `docs/tasks.md`, `docs/database-supabase-legacy.md`. Historical ADR text says "a second notification channel (dropped, ADR-023)".                                                |
| 3   | **`CLAUDE.md` database section:** update the status lines now (what runs where today). The full rewrite for DynamoDB waits until Stage 4 retires Supabase. Don't rewrite the Supabase standards text yet.                                                                                                                                    |
| 4   | The Vercel GitHub App is being uninstalled by the owner. Remove the "dead Vercel GitHub App" known-issue notes (`docs/deployment.md` ~L88, `docs/decisions.md` ~L925, `docs/tasks.md` ~L390).                                                                                                                                                |

## Current state to write (as of 2026-11-27)

Use exactly this. Don't invent anything beyond it. Where something isn't listed here, leave it as it is.

| Area     | Production (live)                                                                                                                                                                  | Staging                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hosting  | Amplify app `peptologics` (`d1zqn3kd1eopzq`), **eu-north-1**, branch `main`. Moves to the us-east-1 app in Stage 2                                                                 | Amplify app `d10n0qgtlyryh5`, **us-east-1**, branch `staging`, https://staging.d10n0qgtlyryh5.amplifyapp.com (live, `APP_ENV=staging`, not indexed) |
| Database | Supabase (`INQUIRY_DATA_STORE` default). DynamoDB `peptologics-prod` arrives in Stage 4                                                                                            | DynamoDB `peptologics-staging` (`INQUIRY_DATA_STORE=dynamodb`). Dev: `peptologics-dev`, used by local machines                                      |
| Email    | Resend (`INQUIRY_EMAIL_PROVIDER` default). **SES production access is granted** (us-east-1, domain `peptologics.com`, configuration set `peptologics-prod`). The switch is Stage 3 | **Off** by default (no email variables). Turned on briefly for testing on 2026-11-27, then off again                                                |
| Branches | `staging` (default) → `main`, as `CLAUDE.md` already says                                                                                                                          |                                                                                                                                                     |

Also make sure these exist in the docs. Mostly link to them; don't duplicate.

- **Contact form** (D33): `/contact`, `POST /api/contact`. It's email only, and the visitor gets a fixed-text confirmation. `docs/api.md` already has it; mention it in `README.md`'s feature list and in `CLAUDE.md` where inquiries and notifications are described.
- **COAs**: `src/features/coa/constants/coaReports.ts` is the single source of truth, and `products.coa_url` is unused. Point to `docs/coa-verification.md`.
- **Naming rule** (D23, D25): the generic compound names behind PL3 and PL2, and their short forms, must not appear in the site, code, docs or file names. The only exceptions are the redirect lines in `next.config.ts`, two migrations, and `public/assets/`. Write this rule **without spelling the names**.
- **Production release order** for the pending migrations: apply `20261127120000` then `20261127130000`, then start the `main` build straight away (see `00-README.md`). Put it in `docs/deployment.md`.
- In `CLAUDE.md`, change every "planned" line that is now true: the staging site is live; DynamoDB is on staging; SES access is granted. Keep "planned" for what isn't done yet: the production move to us-east-1, the prod table, the SES switch.

## Rules

- Don't touch `docs/handoffs/` (local, never committed).
- Don't change any decision's meaning. Wording only.
- Keep `CLAUDE.md`'s structure. Change only the lines that are wrong or mention Vercel/WhatsApp.

## Finish

- `git grep -i vercel` and `git grep -i whatsapp` across tracked files must return **zero**. List anything you kept on purpose (none expected).
- Run `npm run format:check` on the changed files, then `npm run verify`.
- Report back with the PR link, using the template in `00-README.md`, plus a short summary per file.

## Addendum (control chat, 2026-11-27): answers to Chat 10's plan questions

1. **WhatsApp outside the docs:**
   - **Reword the one comment** in `src/features/inquiry/types/inquiry.ts:95` (comment only, no logic). This is the only code edit allowed.
   - **Leave the four Supabase migration files alone.** They are applied history and the CHECK value is schema. List them as kept on purpose.
2. **`TODO(control-chat)` markers in `docs/deployment.md`:** fill only these, with the facts below. Leave the others as they are, because they belong to steps not done yet.
   - **~L198 (DNS for SES): done.**
     - Route 53 hosted zone `Z0694272NS6QYEAVUGQR` holds the 3 SES Easy DKIM CNAME records for `peptologics.com`, plus the custom MAIL FROM domain `mail.peptologics.com` (its MX and SPF records).
     - Created by the control chat on 2026-11-24.
     - The mailbox MX records (Namecheap Private Email) and the root SPF record were not touched.
   - **~L278 (redeploy after a slug change):**
     - In the Amplify console, open the app, then the branch, then **Redeploy this version**.
     - Or ask the control chat to start a `RELEASE` job.
     - A redeploy is needed because product pages are built only during a build (`dynamicParams = false`).
   - **~L32 / ~L165 (creating the us-east-1 app): half done.**
     - Staging exists: app `d10n0qgtlyryh5`, `WEB_COMPUTE`, branch `staging`, compute role `peptologics-amplify-compute-staging`.
     - The build (service) role `AmplifySSRLoggingRole-b72c4fed-…` has a read-only DynamoDB policy, because builds prerender pages.
     - Adding `main` is Stage 2. Keep a TODO only for that part.
   - **~L155 (SSM) and ~L178 (domain and redirects):** not decided or not done. Leave them.
3. The Vercel GitHub App **is uninstalled** (confirmed 2026-11-27). Remove the "dead Vercel GitHub App" notes.
