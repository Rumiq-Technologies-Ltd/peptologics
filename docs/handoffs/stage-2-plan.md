# Stage 2 plan: move the live site to us-east-1 (ADR-033)

Owner: control chat. Status: **done 2026-12-01** (cutover 09:56–10:04 PKT). Old app kept until 2026-12-15 (step 12–13). Docs PR (step 14) pending.

## Goal

`peptologics.com` is served by the us-east-1 Amplify app `d10n0qgtlyryh5` (branch `main`) instead of the
eu-north-1 app `d1zqn3kd1eopzq`. **Nothing else changes:** live keeps Supabase (Stage 4) and Resend
(Stage 3), the same code and the same email addresses. Admin stays off on live (`isAdminEnabled` refuses
`APP_ENV=production`).

## Scope decisions (proposed)

- **One app, two branches:** add `main` to the existing us-east-1 app next to `staging` (D12). No second app.
- **Same code:** the new `main` branch builds the commit live runs today. The held staging → main promotion is
  a separate step, on a different day, so a problem has one cause.
- **Reuse the existing production compute role** `peptologics-amplify-compute-prod` (IAM is global). It already
  holds `ses-send-peptologics-only` for Stage 3.
- **Build-role DynamoDB read on `peptologics-prod`:** moved to Stage 4. Live doesn't read DynamoDB until then.

## A. What the read-only checks found (2026-12-01)

| Item         | Live (eu-north-1 `d1zqn3kd1eopzq`)                                                                                                                                                                                                                                                                                                                                                 | us-east-1 `d10n0qgtlyryh5`                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Env vars     | **App level:** `CUSTOMER_CONFIRMATION_FROM␠` (trailing space), `INQUIRY_NOTIFICATION_FROM`, `INQUIRY_NOTIFICATION_TO`, `NEXT_PUBLIC_SITE_URL`, `RATE_LIMIT_SALT`, `RESEND_API_KEY`, `REVALIDATE_SECRET`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`. **Branch `main`:** `APP_ENV`. Not set: `INQUIRY_EMAIL_PROVIDER` (= Resend), `NEXT_PUBLIC_CONTACT_EMAIL` | App level: none. Branch `staging` only                                                |
| Rules        | www → apex 301 (two rules: bare and `/<*>`), plus the default `/<*>` → `/index.html` 404-200                                                                                                                                                                                                                                                                                       | default 404-200 rule only                                                             |
| Compute role | app level: `peptologics-amplify-compute-prod` (trust: eu-north-1 app only; inline `ses-send-peptologics-only`)                                                                                                                                                                                                                                                                     | branch `staging`: `peptologics-amplify-compute-staging`                               |
| Build spec   | passes `SUPABASE_ RESEND_ INQUIRY_ CUSTOMER_ NEXT_PUBLIC_ REVALIDATE_ RATE_LIMIT_ APP_ENV`                                                                                                                                                                                                                                                                                         | same plus `DYNAMODB_`                                                                 |
| Domain       | `peptologics.com` (apex + `www`) → branch `main`, Amplify-managed certificate, CloudFront `d2h8jk88sejbh6`                                                                                                                                                                                                                                                                         | none                                                                                  |
| Tags         | `project=peptologics`                                                                                                                                                                                                                                                                                                                                                              | **none**                                                                              |
| Alarm        | `peptologics-live-email-failures` (OK) → SNS `peptologics-site-alerts`, filter on 6 events                                                                                                                                                                                                                                                                                         | none. Log streams are named `<branch>/…`, but metric filters apply to the whole group |

Route 53: apex `A` alias and `www` `CNAME` (TTL 500) point to `d2h8jk88sejbh6.cloudfront.net`; the ACM
validation `CNAME` for the current certificate. MX and root SPF are untouched by everything below.

**Supabase is in us-east-1** (its database address is in AWS us-east-1). Live today crosses the Atlantic
for every database read; after the move it doesn't, so pages should get faster.

## B. Build the new production branch (live unaffected)

1. IAM: add the us-east-1 app (`arn:aws:amplify:us-east-1:845322644840:apps/d10n0qgtlyryh5*`) to the trust
   of `peptologics-amplify-compute-prod`, keeping the eu-north-1 app so the old app still works as rollback.
   Add tag `environment=prod`.
2. Amplify: tag the us-east-1 app `project=peptologics`.
3. Amplify: connect branch `main` on `d10n0qgtlyryh5`, stage `PRODUCTION`, auto-build on, compute role
   `peptologics-amplify-compute-prod`.
4. **Branch-level** env vars on `main` (never app level, or staging would inherit them), copied from live
   machine-to-machine, values never printed: the 10 live app-level variables plus `APP_ENV=production`.
   **`CUSTOMER_CONFIRMATION_FROM` is written without the trailing space**, so customer confirmations come from
   the address set there instead of falling back to inquiries@. Nothing else is added (no Cognito, media,
   DynamoDB or SES variables).
5. Build `main`. Check on `https://main.d10n0qgtlyryh5.amplifyapp.com`: `/api/health` (database reachable,
   email configured), home, products, a product page, `/lab-testing`, `/contact`, `robots.txt`, `/admin` = 404,
   and compare page by page with live. Inquiry and contact submits can't be tested here (the origin check only
   trusts peptologics.com); they're tested after the cutover.

## C. Alarm in us-east-1 (before the cutover)

6. SNS topic `peptologics-site-alerts` in us-east-1, email subscription to the same address as today (you click
   "Confirm subscription" in the email once).
7. Metric filter `email-send-failures` on `/aws/amplify/d10n0qgtlyryh5` → `PeptoLogics/EmailSendFailures`, alarm
   `peptologics-live-email-failures` (Sum ≥ 1 in 5 min, missing = OK, alarm + OK → SNS).
   **Caveat:** staging writes to the same log group and runs with email off, so the filter keeps only the
   4 failure events and leaves out `email_skipped_not_configured` and `contact_email_not_configured` (a
   production build can't start without email settings anyway). Later, optional: a small code PR that adds the
   environment to every log line, so the filter can match production only.

## D. Cutover (short window, quiet hour, you present)

8. A day before: request a free ACM certificate in us-east-1 for `peptologics.com` + `www.peptologics.com`
   (DNS validation in Route 53), so the new app doesn't wait for one at the cutover.
9. Remove the domain from the old app, then add it to the new app on branch `main` (apex + `www`) with the
   certificate from step 8; Amplify updates the Route 53 records. A domain can be on only one app (and one
   CloudFront distribution) at a time, so the site is unreachable or shows a certificate error until the new
   association is live: **expected 5–15 minutes, up to ~30**.
10. Add both www → apex 301 rules to the new app (the default 404-200 rule is already there).
11. Check: apex, `www` (redirect), certificate, `/api/health`, a real inquiry marked "Control chat test –
    please ignore" (email arrives in the inbox, and the customer confirmation arrives from the corrected sender),
    the contact form, and the alarm in OK.

## E. After the cutover

12. Keep the old app for **2 weeks** as the rollback (re-add the domain there: same short gap). Turn its
    auto-build off so it doesn't build every `main` push. Leave the eu-north-1 alarm and SNS topic until then.
13. After 2 weeks and your OK: delete the old app, the eu-north-1 alarm, metric filter and SNS topic, and the
    eu-north-1 line from the compute role's trust.
14. Docs PR: deployment.md (hosting table, TODO(control-chat) markers, cutover steps), CLAUDE.md hosting lines,
    this README and memory.

## Cost

- Amplify us-east-1 is priced like eu-north-1 (build minutes, SSR requests, data out), so the bill moves
  rather than grows. The 2-week overlap costs little with the old app not building: **about $1–3 in total**.
- ACM certificate, IAM and tags: free. SNS + alarm + metric filter: **about $0.10/month**.

## Risks

- **Downtime at the cutover** (step 9): 5–15 min expected. Low traffic (under 10 inquiries a day), at a quiet hour.
- **Wrong or missing env var:** caught by the build guardrails (`src/lib/env.ts`) and step 5 before any traffic moves.
- **Customer confirmation sender changes** (the trailing-space fix). Wanted; the domain is verified with Resend.
- **The compute role's trust lists both apps** for 2 weeks. Only branches configured with it can use it, and only
  the control chat changes that.
- **Shared log group** for staging and live (step 7 caveat).

## Rollback

Before step 9: nothing to roll back; live hasn't changed. After: move the domain back to the old app (same
short gap). The old app stays as it is for 2 weeks.
