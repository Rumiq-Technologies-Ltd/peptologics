# Stage 4 plan: live on DynamoDB, admin on live, cleanups now (ADR-035, D35)

Owner: control chat (AWS) + one worker chat (code). Status: **Parts A–D done; live on DynamoDB since 2026-12-02 04:50 UTC** (see README log). **Part E done 2026-12-02** (Supabase code and settings removed, live `075015e`). Supabase project deleted and Resend account closed by the owner (2026-12-02). **Stage 4 complete.**
The owner asked (2026-12-01) not to wait for 15 Dec: do the cleanups and the DynamoDB move now.

## Goal

1. **Cleanups now:** delete the old eu-north-1 site and its leftovers; remove Resend everywhere (settings, DNS,
   code, account).
2. **Stage 4:** live (`main`) reads and writes **DynamoDB `peptologics-prod`** instead of Supabase, with zero
   downtime (D6); `/lab-testing` reads COAs from DynamoDB; the **admin (`/admin`) goes live** with its own
   production sign-in pool, media bucket and image CDN.
3. Supabase stays **read-only as the fallback** for a short window (D7), then a last work item removes the
   Supabase code, `coaReports.ts` and the Supabase project.

## What the checks found (read-only, 2026-12-01)

| Item                  | State                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DynamoDB              | `peptologics-dev`, `peptologics-staging` exist. **No `peptologics-prod` yet**                                                                                                                                                                                                                                                                      |
| Cognito               | `peptologics-admin-staging` only. **No production pool yet**                                                                                                                                                                                                                                                                                       |
| S3 / CloudFront       | media bucket + CloudFront for dev and staging. **No production bucket or CDN yet**                                                                                                                                                                                                                                                                 |
| Prod compute role     | only `ses-send-peptologics-only`. **No DynamoDB or S3 access yet**                                                                                                                                                                                                                                                                                 |
| `main` settings       | 13: Supabase ×3, SES ×2, email addresses ×3, `RESEND_API_KEY`, `REVALIDATE_SECRET`, `RATE_LIMIT_SALT`, `APP_ENV`, site URL                                                                                                                                                                                                                         |
| Code                  | `INQUIRY_DATA_STORE` switch, migration script (`--since`, `--counter-floor`, `--allow-prod`) and COA seed script are ready. Admin is blocked on production by one line in `src/lib/admin/enabled.ts` (meant to be removed at Stage 4). Resend code: `src/lib/resend/`, the `resend` choice in `env.ts` and `email/index.ts`, `.env.example`, tests |
| Old site (eu-north-1) | app `d1zqn3kd1eopzq` (auto-build off, no domain); alarm `peptologics-live-email-failures`; SNS `peptologics-site-alerts`; metric filter `email-send-failures`; log group `/aws/amplify/d1zqn3kd1eopzq` (11.6 MB); its line in the prod role's trust policy                                                                                         |
| Resend DNS            | `resend._domainkey` TXT, `send` MX, `send` TXT. **Root MX, root SPF, `privateemail._domainkey`, `mail.*` and the SES DKIM CNAMEs stay**                                                                                                                                                                                                            |
| Other leftovers       | SES test identity `fasih.shaukat@rumiq.ai` ("delete after the SES switch is proven")                                                                                                                                                                                                                                                               |

## Part A: cleanups (control chat, today, no build)

1. **Old site:** delete app `d1zqn3kd1eopzq`, its alarm, SNS topic, metric filter and log group (all
   eu-north-1), and remove its line from the trust policy of `peptologics-amplify-compute-prod`. Permanent;
   nothing points at it since 2026-12-01.
2. **Resend DNS:** delete the 3 records above (copies saved in this file's log first).
3. **SES test identity:** delete `fasih.shaukat@rumiq.ai` (the domain identity covers all sending).
4. **Owner:** close the free Resend account (after step 2).
5. `RESEND_API_KEY` is removed from `main` in Part D, so it rides on the cutover build instead of costing an
   extra one.

## Part B: AWS for production (control chat, before the cutover, no build)

1. **Table `peptologics-prod`:** same key schema and GSI1–GSI3 as staging, on-demand, TTL on `expires_at`,
   **point-in-time recovery on**, **deletion protection on**, tags `project=peptologics, environment=prod`.
2. **IAM:** prod compute role gets `dynamodb-prod-table-only` (the 7 actions in ADR-035, this table and its
   indexes only) and `s3-media-prod-only` (`uploads/*`, `products/*`, `coa/*`, as on staging). The shared
   build role gets read-only on `peptologics-prod` (prerendering).
3. **Media:** bucket `peptologics-media-prod` (private, SSE, the same lifecycle and CORS as staging but only
   from `https://peptologics.com`) + CloudFront "PeptoLogics product images (prod)" with OAC.
4. **Cognito:** pool `peptologics-admin-prod`, a copy of the staging pool's settings (no public sign-up,
   password + authenticator app, Owner/Editor groups), callbacks on `https://peptologics.com/...`. One
   **Owner** user with the email the owner chooses; the owner sets the password and the authenticator on
   first sign-in.
5. **Copy the data (dry run first, then apply):**
   - `migrate-supabase-to-dynamodb.ts --table peptologics-prod --allow-prod` (all products, orders,
     notifications, including soft-deleted rows, D9) and `--counter-floor <highest order + 100>`;
   - `seed-coa-reports.ts --table peptologics-prod --allow-prod` (today's COAs, unchanged);
   - check the report: counts and sums match, every check passes. No customer values are printed.

## Part C: code (one worker chat, one work item, branch `feature/stage-4-prod-dynamodb`)

1. Remove the production line in `isAdminEnabled` (+ its test).
2. Remove Resend: `src/lib/resend/`, the `resend` choice (SES becomes the only provider; `INQUIRY_EMAIL_PROVIDER`
   accepts only `ses`, or is removed with SES as the default, the worker proposes which), `RESEND_API_KEY` in
   `env.ts`, `.env.example`, tests and comments.
3. Docs: CLAUDE.md (database, email, hosting, COA lines), `deployment.md`, `admin.md`, `coa-verification.md`,
   ADR-035/037/038 status.
4. **Kept on purpose:** the Supabase code and `coaReports.ts`, because they are the 2-week rollback. They go in
   Part E.
5. `npm run verify` passes; the worker asks the owner, then pushes to `staging` once (one build) and tests
   there: site, inquiry, contact form, admin sign-in, `/lab-testing`.

## Part D: cutover (control chat, about 20 minutes, zero downtime)

1. Note the time **T** and run the full copy (Part B.5) again just before, so the gap is small.
2. On `main` (branch level, merged with the existing values): **add** `INQUIRY_DATA_STORE=dynamodb`,
   `DYNAMODB_TABLE_NAME=peptologics-prod`, the 3 Cognito and 2 media settings; **remove** `RESEND_API_KEY`;
   **keep** the 3 `SUPABASE_*` for the rollback.
3. Ask the owner, then merge `staging` into `main` (`--no-ff`) and push: **one** build carries both the code and
   the new settings. The old build serves until the new one is live, so the site and forms stay up.
4. **Delta copy** `--since T`: picks up any inquiry the old build saved in Supabase during the switch.
5. Refresh `/lab-testing` (one call to `/api/revalidate` with the existing secret).
6. **Tests on live:** all pages 200 and identical to before (products, prices, images, 14 COAs); test inquiry
   (hello@ as customer) gets a number above the floor and both emails; contact form; `/admin` sign-in with the
   authenticator; the test inquiry shows in admin orders, then is hidden as a test; old product addresses still
   redirect (308); no staging banner; `robots.txt` open.
7. Supabase: the owner turns off writes (read-only) as the fallback.

## Part E: after the fallback window (owner's OK)

- Worker chat: remove the Supabase code, `supabase/`, the Supabase variables, `coaReports.ts` (live then reads
  COAs only from DynamoDB) and rewrite the CLAUDE.md database section (one push, one build).
- Control chat: remove the 3 `SUPABASE_*` from `main`; the owner pauses or deletes the Supabase project.

## Rollback

- During Part D or the fallback window: set `INQUIRY_DATA_STORE=supabase` on `main` and rebuild (about 5 min).
  Inquiries saved in DynamoDB meanwhile must be copied back by hand (there is no reverse script), so roll back
  only for a real fault.
- Resend: none after Part A. Email has run on SES since 12:30 with all checks passing.

## Cost

| Item                                                      | Monthly           |
| --------------------------------------------------------- | ----------------- |
| DynamoDB on-demand + PITR (tiny data, < 10 inquiries/day) | under $0.50       |
| S3 + CloudFront for images                                | under $0.50       |
| Cognito (1–2 staff users, within the free tier)           | $0                |
| Deleting the old site's alarm and logs                    | saves about $0.10 |
| Builds: 1 staging + 1 production                          | about $0.10 once  |

## Risks

- **Order numbers:** the counter floor (highest + 100) keeps new numbers above anything Supabase saves during
  the switch.
- **Eventually consistent catalog reads** (ADR-035): harmless for the catalog.
- **Admin on live is new:** sign-in is behind a password and an authenticator code, with no public sign-up; one
  Owner account only.
- **Real customer data** moves in Part B and D: the scripts print counts only; nothing goes into logs, docs or
  screenshots.
