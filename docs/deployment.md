# Deployment — PeptoLogics

**Today:** AWS Amplify Hosting (Next.js SSR, `WEB_COMPUTE`). Production runs on Supabase (PostgreSQL) and
Resend (email); staging runs on DynamoDB.
Production and staging are branches of one Amplify app in `us-east-1` ([ADR-033](./decisions.md), since
2026-12-01). **Planned:** DynamoDB replaces Supabase (ADR-035) and Amazon SES replaces Resend (ADR-037).

> **The previous host is no longer used.** Earlier versions of this document described its setup.
> Nothing here depends on it. ADR-033 records the move.

## Current state (2026-12-01)

| Area     | Production (live)                                                                                                                                                                           | Staging                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hosting  | Amplify app `peptologics` (`d10n0qgtlyryh5`), **us-east-1**, branch `main`, <https://peptologics.com> (since 2026-12-01, Stage 2)                                                           | Amplify app `d10n0qgtlyryh5`, **us-east-1**, branch `staging`, <https://staging.d10n0qgtlyryh5.amplifyapp.com> (live, `APP_ENV=staging`, not indexed) |
| Database | Supabase (`INQUIRY_DATA_STORE` default). DynamoDB `peptologics-prod` arrives in Stage 4                                                                                                     | DynamoDB `peptologics-staging` (`INQUIRY_DATA_STORE=dynamodb`). Dev: `peptologics-dev`, used by local machines                                        |
| Email    | Resend (`INQUIRY_EMAIL_PROVIDER` default). **SES production access is granted** (`us-east-1`, domain `peptologics.com`, configuration set `peptologics-prod`). The switch to SES is Stage 3 | **Off** by default (no email variables). Turned on briefly for testing on 2026-11-27, then off again                                                  |

Branches: `staging` (default) → `main` (see [Branches and promotion](#branches-and-promotion)).

Related: the contact form (`/contact`, `POST /api/contact`, email only) is described in
[api.md](./api.md). COAs are listed in `src/features/coa/constants/coaReports.ts` and explained in
[coa-verification.md](./coa-verification.md).

Domain: **peptologics.com**. DNS is hosted in **Route 53**. Mailboxes are on **Namecheap Private
Email**, so the `MX` records and the root SPF record must never be touched when changing the web or
sending setup (see [DNS](#dns)).

Anything marked `TODO(control-chat)` is an AWS step whose exact console or CLI detail is supplied by
the control chat. Workers do not run AWS commands.

---

## Hosting

| Item          | Today ([ADR-033](./decisions.md))                                                            |
| ------------- | -------------------------------------------------------------------------------------------- |
| Service       | AWS Amplify Hosting, `WEB_COMPUTE` (Next.js SSR)                                             |
| App           | `peptologics` (id `d10n0qgtlyryh5`), **us-east-1**, tag `project=peptologics`                |
| Branch builds | two branch sites: `main` (production, `peptologics.com`) and `staging`. There is no dev site |
| Previews      | the `staging` site                                                                           |

Amplify builds a branch when it receives a push. Merging a PR into `main` deploys production.

| Branch    | Stage       | Compute role                          | Domain                                   |
| --------- | ----------- | ------------------------------------- | ---------------------------------------- |
| `main`    | PRODUCTION  | `peptologics-amplify-compute-prod`    | `peptologics.com`, `www.peptologics.com` |
| `staging` | DEVELOPMENT | `peptologics-amplify-compute-staging` | `staging.d10n0qgtlyryh5.amplifyapp.com`  |

- **Environment variables are set per branch, never at app level.** An app-level variable reaches both
  branches, so staging would inherit production's database keys and email settings.
- The build (service) role `AmplifySSRLoggingRole-b72c4fed-…` is shared by both branches. It has a
  read-only DynamoDB policy on `peptologics-staging`, because builds prerender pages. `main` gets the same
  read on `peptologics-prod` at Stage 4.
- The domain uses an ACM certificate in `us-east-1` (DNS-validated in Route 53), attached to the domain
  association as a custom certificate.
- Both branches write to one log group, `/aws/amplify/d10n0qgtlyryh5` (streams prefixed `main/` and
  `staging/`). The live email alarm `peptologics-live-email-failures` (SNS `peptologics-site-alerts`,
  us-east-1) therefore counts only send failures, not the "not configured" events staging logs while its
  email is off.

**Stage 2 (2026-12-01).** Production moved here from the `eu-north-1` app `d1zqn3kd1eopzq`. That app has
no domain and auto-build off, and is kept only as a rollback until it is deleted. Moving a domain between
Amplify apps means removing it from one app before adding it to the other, so expect a few minutes of
downtime (about 7 minutes on 2026-12-01).

## Environments

| Environment | Where it runs                   | Database today                   | Database planned (ADR-035)                    | `APP_ENV`    | `NEXT_PUBLIC_SITE_URL`     | Indexed |
| ----------- | ------------------------------- | -------------------------------- | --------------------------------------------- | ------------ | -------------------------- | ------- |
| Development | a developer's machine           | the one Supabase project         | `peptologics-dev` table                       | unset        | `http://localhost:3000`    | n/a     |
| Staging     | Amplify branch `staging` (live) | `peptologics-staging` (DynamoDB) | `peptologics-staging` table, seeded from prod | `staging`    | the staging site's own URL | **no**  |
| Production  | Amplify branch `main`           | the one Supabase project         | `peptologics-prod` table                      | `production` | `https://peptologics.com`  | yes     |

> **One Supabase project serves every environment today.** A developer's laptop writes orders to the
> database production reads. The DynamoDB move (planned, ADR-035) separates them into three tables,
> and the dev table is used only from developers' own machines.

`APP_ENV` is the environment flag (ADR-032). Only `production` opens `robots.txt` and enables the
launch-critical build checks below. `NODE_ENV` cannot be used for this, because a staging build also
runs with `NODE_ENV=production`. Do **not** set `NEXT_PUBLIC_SITE_URL` to the production domain on
the staging site: canonicals and structured data would name the production host from a staging build.

## Pre-deploy gate

All of these must pass. A failure blocks the deploy.

```bash
npm run verify      # typecheck + lint + format + unit tests + build
npm run test:e2e    # Playwright specs against a production build
```

There is no CI on GitHub (ADR-041): run `npm run verify` before every push. The `ci` workflow in
`.github/workflows/ci.yml` is switched off, not deleted, so it can be turned back on with
`gh workflow enable ci`.

---

## Branches and promotion

Only two long-lived branches exist: `main` (production) and `staging`. **`staging` is the default
branch.** `dev` is retired (tag `archive/dev`). The reasoning is in [ADR-034](./decisions.md).

Changes reach both branches by a direct push (ADR-041, D43). There are no pull requests.

| Flow      | Work on                          | Reaches                          | How                                                               |
| --------- | -------------------------------- | -------------------------------- | ----------------------------------------------------------------- |
| Feature   | `staging` (`feature/*`, `fix/*`) | `staging`                        | merge the finished work item, **one push**                        |
| Promotion | `staging`                        | `main`                           | `git merge --no-ff staging` on `main`, **one push**               |
| Hotfix    | `main` (or `hotfix/*`)           | `main`, then back into `staging` | push the fix to `main`, then merge `main` into `staging` and push |

- **Push to `staging` only once a whole work item is done**, never after each small commit: every push
  to `staging` or `main` starts an Amplify build (about 5 minutes). Pushing a `feature/*` or `fix/*`
  branch builds nothing.
- **Ask the owner before every push** to `staging` or `main`; after the owner confirms, run
  `npm run verify` and push only if it passes. This applies to worker chats too.
- Docs-only changes wait for the next work item, or carry `[skip-cd]` in the commit message so Amplify
  skips the build.
- Ruleset `no-force-push-no-delete` blocks force-pushes and deletion on `main` and `staging`. The
  earlier rulesets `main-protection` and `staging-protection` (PR required, check `ci` required) are
  **disabled**, not deleted.
- Undo a bad change with `git revert <commit>` and a push, or redeploy the previous build in Amplify.

--------- | -------------------------------- | --------- | --------------------------------------------------------------------------- |
| Feature | `staging` (`feature/*`, `fix/*`) | `staging` | **squash** |
| Promotion | `staging` | `main` | **merge commit**, never squash |
| Hotfix | `main` (`hotfix/*`) | `main` | **squash**, then back-merge `main` into `staging` by PR with a merge commit |

- Test locally before opening a PR. Local code runs against the dev data (planned: the
  `peptologics-dev` table).
- A guard in CI fails any PR into `main` whose source is not `staging` or `hotfix/*`.
- `main` and `staging` are protected by rulesets: no deletion, no force-push, PR required, **0 required
  approvals** (the owner is the only approver and GitHub does not let you approve your own PR), check
  `ci` required. `staging-protection` also requires the branch to be up to date with `staging`;
  `main-protection` does not, so a promotion never needs a back-merge first.
- Never commit directly to `main` or `staging`.

---

## Production release order (pending migrations)

Until the change in ADR-039 (amended) reaches `main`, product pages are built only at build time
(`dynamicParams = false`), so the renamed product slugs exist only after a build that sees the renamed
data. Once it is released, product pages are rendered on every request and this ordering no longer
matters for them. Release in this order:

1. Apply migration `20261127120000` to the production database.
2. Apply migration `20261127130000`.
3. Start the `main` build straight away.

Start the build straight after step 2, not after the deploy of any other change.

---

## Environment variables

Today these live in **Amplify environment variables**. The Amplify build spec writes them into
`.env.production` at build time. Set them per branch.

| Variable                                                      | Value                                                                                                                   |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `APP_ENV`                                                     | `production` on `main`, `staging` on `staging`, unset locally                                                           |
| `SUPABASE_URL`                                                | `https://<project-ref>.supabase.co` (retired by ADR-035 once merged)                                                    |
| `SUPABASE_ANON_KEY`                                           | Supabase → Settings → API → `anon` key                                                                                  |
| `SUPABASE_SERVICE_ROLE_KEY`                                   | Supabase → Settings → API → `service_role`. Secret                                                                      |
| `NEXT_PUBLIC_SITE_URL`                                        | `https://peptologics.com` on production only, no trailing slash                                                         |
| `INQUIRY_EMAIL_PROVIDER`                                      | `resend` or `ses`. Unset means `resend`. Flip + rebuild to switch/roll back (ADR-037)                                   |
| `INQUIRY_SES_CONFIGURATION_SET`                               | `peptologics-prod`. Required in production when the provider is `ses`                                                   |
| `RESEND_API_KEY`                                              | Resend → API Keys. Secret. Needed only while the provider is `resend`                                                   |
| `INQUIRY_NOTIFICATION_FROM`                                   | `PeptoLogics <inquiries@peptologics.com>`: note the space before `<`                                                    |
| `INQUIRY_NOTIFICATION_TO`                                     | Where inquiries land. Comma-separated for several recipients                                                            |
| `NEXT_PUBLIC_CONTACT_EMAIL`                                   | Public address shown in the footer and on the contact page                                                              |
| `NEXT_PUBLIC_COGNITO_USER_POOL_ID` / `_CLIENT_ID` / `_DOMAIN` | Admin sign-in (ADR-038, [admin.md](./admin.md)). Not secrets. Set all three or none. Staging only until Stage 4         |
| `NEXT_PUBLIC_MEDIA_BUCKET_NAME` / `_BASE_URL`                 | Admin product images (ADR-039). Not secrets. Set both or neither. Base URL is the CloudFront address, no `/` at the end |
| `REVALIDATE_SECRET`                                           | 24 random bytes hex. Secret                                                                                             |
| `RATE_LIMIT_SALT`                                             | 24 random bytes hex. Secret. Changing it resets all rate-limit windows                                                  |

Generate the two secrets:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Two Amplify rules that fail **silently**:

1. **The server runtime only receives variables with an allowed prefix.** The Amplify build spec
   passes a variable to the runtime only if its name starts with `SUPABASE_`, `RESEND_`, `INQUIRY_`,
   `CUSTOMER_`, `NEXT_PUBLIC_`, `REVALIDATE_`, `RATE_LIMIT_` or `APP_ENV`. A new variable with any
   other prefix is set in the console, builds fine, and never reaches the live site. The control chat
   adds the prefix to the build spec. Raise this in the PR that introduces the variable.
2. **Amplify does not allow variable names that start with `AWS_`.** Use another name.

Build-time guardrails in `src/lib/env.ts` fail the build rather than deploy something
half-configured. The first two exist because both failures happened on the live site and neither was
visible from inside the application (ADR-025, amended by ADR-032):

- `NEXT_PUBLIC_SITE_URL` must be a real domain when `APP_ENV=production`, not `localhost` and not
  `*.amplifyapp.com`. Pointed at the deployment URL, every canonical link, Open Graph URL, sitemap
  entry and JSON-LD `@id` names a host that is not the one being served.
- `INQUIRY_NOTIFICATION_FROM` and `INQUIRY_NOTIFICATION_TO` are required when `APP_ENV=production`,
  plus `RESEND_API_KEY` while the provider is `resend` (the default), or
  `INQUIRY_SES_CONFIGURATION_SET` when it is `ses`. Email is the only notification channel, so
  without them an inquiry saves, returns `201`, shows the customer a reference number, and nobody is
  told about the lead.
- `SUPABASE_SERVICE_ROLE_KEY` is required when `NODE_ENV=production`.
- `RATE_LIMIT_SALT` must not be the development default.
- `CUSTOMER_CONFIRMATION_FROM` is optional and falls back to `INQUIRY_NOTIFICATION_FROM`. The customer
  confirmation (ADR-027) goes to an address a stranger typed, so the sending domain must be verified
  with the mail provider or every confirmation records `failed` in the dead-letter list.

> **`NEXT_PUBLIC_SITE_URL` must name the primary host.** The primary host is the apex,
> `https://peptologics.com`: Amplify 301-redirects `https://www.peptologics.com/<*>` to it. The
> redirect is needed because the inquiry origin check once refused every request from the `www` host
> with 403.

**Planned (ADR-033, ADR-035, ADR-037).** DynamoDB and SES will be reached through the Amplify app's
IAM role, with no access keys. Remaining secrets stay in Amplify environment variables.
TODO(control-chat): decide whether the remaining secrets move to SSM Parameter Store.

---

## First-time Amplify setup

Do these in order. The domain only enters at step 5.

1. **Create the app.** Amplify Hosting, platform `WEB_COMPUTE`, connected to
   `Rumiq-Technologies-Ltd/peptologics`. Framework preset Next.js; the repo needs no build overrides.
   Done: app `d10n0qgtlyryh5` with branches `staging` and `main` (see [Hosting](#hosting)).
2. **Set the environment variables** from the table above, **per branch** (never at app level).
3. **Deploy a branch and check it.** Against the branch URL:

   ```bash
   curl -s https://<branch-url>/api/health | jq
   ```

   Expect `database: "reachable"` and `channels.email: "configured"`.

4. **Promote.** Merge a `staging` → `main` PR. Amplify builds and releases `main`.
5. **Add the domain and the redirects.** Done for `main`. Request the ACM certificate (`us-east-1`, apex +
   `www`, DNS validation) before touching the domain, then associate `peptologics.com` (apex and `www`)
   with branch `main` using that certificate; Amplify updates the Route 53 apex alias and `www` record.
   The app's rewrite rules, in order:

   | Source                            | Target                        | Type    |
   | --------------------------------- | ----------------------------- | ------- |
   | `https://www.peptologics.com`     | `https://peptologics.com`     | 301     |
   | `https://www.peptologics.com/<*>` | `https://peptologics.com/<*>` | 301     |
   | `/<*>`                            | `/index.html`                 | 404-200 |

---

## DNS

DNS for `peptologics.com` is hosted in **Route 53**. Mail is on **Namecheap Private Email**: the `MX`
records point to `privateemail.com`, the root SPF record includes it, and DMARC is `p=none`.

- **Never change or remove the `MX` records or the root SPF `TXT` record.** Doing so stops staff mail.
- Mail-sending setup for the web app uses DKIM `CNAME` records and a custom MAIL FROM subdomain, never
  the root SPF.
- Never `CNAME` the apex. Amplify domain association handles the apex and `www` records.
- Propagation is usually minutes and can be up to 48 hours. Check with:

```bash
nslookup peptologics.com
nslookup www.peptologics.com
```

**Done for SES (2026-11-24, by the control chat).** Route 53 hosted zone `Z0694272NS6QYEAVUGQR` holds
the 3 SES Easy DKIM `CNAME` records for `peptologics.com`, plus the custom MAIL FROM domain
`mail.peptologics.com` (its `MX` and SPF records). The mailbox `MX` records (Namecheap Private Email)
and the root SPF record were not touched.

### Sending domain for email

**Today (Resend).** The sender domain must be verified in Resend with its SPF/DKIM records before
inquiry email can reach anyone but the Resend account owner. Production must not ship on the sandbox
sender `onboarding@resend.dev`.

**SES (ADR-037).** Amazon SES in `us-east-1` replaces Resend once `INQUIRY_EMAIL_PROVIDER=ses` is set and proven. Both variables use the `INQUIRY_` prefix, so the Amplify build spec already passes them. The app's IAM role supplies credentials; there are no keys. The sender addresses stay as
they are today. Expected volume is under 10 inquiries a day.

---

## Security headers

Set in [`next.config.ts`](../next.config.ts) so they apply to `next start` and to any host, and so a
change to them goes through review.

| Header                       | Value                                                  |
| ---------------------------- | ------------------------------------------------------ |
| `Content-Security-Policy`    | `default-src 'self'` + the directives listed below     |
| `Strict-Transport-Security`  | `max-age=63072000; includeSubDomains; preload`         |
| `X-Content-Type-Options`     | `nosniff`                                              |
| `X-Frame-Options`            | `DENY`                                                 |
| `Referrer-Policy`            | `strict-origin-when-cross-origin`                      |
| `Permissions-Policy`         | camera, microphone, geolocation, payment, usb all `()` |
| `Cross-Origin-Opener-Policy` | `same-origin`                                          |

`X-Powered-By` is suppressed.

**`script-src` includes `'unsafe-inline'`, deliberately.** A nonce would have to be generated per
request, which makes every page dynamic and discards the static prerendering the whole site is built
on; the disclaimer gate's pre-paint script also has to run before hydration, so it cannot wait for
React to attach a nonce. A hash-based policy fails on the per-page JSON-LD. What the policy still
buys is real: no third-party origin can load anything, `object-src 'none'`, `base-uri 'self'`,
`form-action 'self'` and `frame-ancestors 'none'`. Full reasoning is in the config's own comment.

Verify after deploy:

```bash
curl -sI https://peptologics.com | grep -Ei "content-security|strict-transport|x-frame|referrer|permissions"
```

---

## Database migrations

**Today (Supabase).** Applied through migrations only. Never edit production schema by hand.

> **Read this before running `supabase db push`.** The remote migration history was written by the
> Supabase MCP tooling, so its versions (`20260806073131_helpers`, …) do **not** match the local
> filenames (`20260806100000_helpers.sql`, …). A plain `db push` would treat every local file as new
> and try to re-create tables that already exist. The schema is identical; only the ledger disagrees.
>
> Reconcile once, before the next schema change, by telling Supabase the local versions are already
> applied:
>
> ```bash
> npx supabase link --project-ref pmbatptoffscqtnfmhbz
> npx supabase migration list            # shows local vs remote side by side
> npx supabase migration repair --status applied <local-version>   # once per existing file
> ```
>
> After that, `db push` behaves normally for new migrations. Until then, apply schema changes the way
> the existing ones were applied and commit the matching `.sql` file so the repo stays the record of
> truth.

All twelve migrations are applied to project `pmbatptoffscqtnfmhbz`, including
`create_inquiry_email_only` from the removal of the second notification channel.

**Planned (ADR-035).** DynamoDB replaces Supabase, so this section is rewritten by the DynamoDB
workstream together with `docs/database.md`.

## Adding a product to the catalog

**Staging and developer machines (admin, ADR-039).** Staff add a product at `/admin/products/new`. Nothing
else is needed: `/products/[slug]` is rendered on every request (`force-dynamic`), so the new page works
on its first request and an edit, archive or restore shows on the next one. There is no build webhook.

- **Why dynamic:** on Amplify, CloudFront holds a page for the `s-maxage` Next sends and nothing the app
  can call purges it, so a cached product page kept the old price, and an archived product's page kept
  answering 200, for up to an hour. A dynamic page is sent `private, no-cache, no-store`.
- `/`, `/products`, `/lab-testing` and the sitemap are static with `revalidate = 60`, so an edit can take
  up to a minute to show there. The save also calls `revalidatePath` for them (origin only).
- To check a product page on Amplify, look at the response headers: `cache-control: private, no-cache,
no-store` and no `x-cache: Hit from cloudfront`.

**Production, until Stage 4 (Supabase).** Inserting a row into `products` is **not** enough to make its
page reachable:

1. Insert the row (via a seed edit and re-run, or Supabase Studio).
2. **Trigger a redeploy** so `generateStaticParams` picks up the new slug: in the Amplify console open
   the app, then the branch, then **Redeploy this version**, or ask the control chat to start a
   `RELEASE` job.
3. `POST /api/revalidate` refreshes the catalog listing, but does **not** create the new detail page.

Editing an existing product, including its price, needs no redeploy. It propagates within the hour,
or immediately with:

```bash
curl -X POST https://peptologics.com/api/revalidate \
  -H "Authorization: Bearer $REVALIDATE_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"slug":"pl3-10mg"}'
```

`/`, `/products` and `/lab-testing` are purged too, with or without a slug: a price appears in three
places and a certificate in a fourth, and they must not disagree. Full contract in [api.md](./api.md).

> **A data-only change plus a redeploy is not always enough.** A build can restore `.next/cache`, and
> a prerendered page whose ISR entry is still valid can be reused even though the database behind it
> changed. Seen locally: after publishing eight certificates, a rebuild kept serving the old empty
> list until `.next` was deleted. If a change is invisible after a deploy, call
> `POST /api/revalidate`: it is instant and cheaper than a cache-cleared rebuild.

### Product images (admin)

Uploaded from the browser straight to S3 with a presigned PUT, checked and converted on the server,
and served through CloudFront. Needs per environment: a private bucket (`peptologics-media-dev`,
`-staging`, `-prod`) with prefixes `uploads/` (expires after one day) and `products/` (served), CORS
for the site origin (`PUT`), a CloudFront distribution with origin access control that serves only
`products/*`, and the compute role allowed `s3:PutObject` and `s3:GetObject` on both prefixes and
`s3:DeleteObject` on `uploads/*`. Then set `NEXT_PUBLIC_MEDIA_BUCKET_NAME` and
`NEXT_PUBLIC_MEDIA_BASE_URL`. The existing `public/products/*` images keep working.

## Notification channels

**Email is the only channel.** A second channel was removed at the client's request (ADR-023). There
are no Meta credentials to obtain and nothing in the deploy checklist that waits on Meta.

If it is ever wanted back, the work is an adapter plus one entry in `NotificationService.dispatch`:
`notification_log` and its repository are already channel-generic, and the table's CHECK constraint
still permits that channel's value.

Watch `notification_log` for the dead-letter list. Anything left `pending` or `failed` is a lead
nobody was told about:

```sql
select order_id, channel, status, attempts, error_message, created_at
  from notification_log
 where status in ('pending', 'failed')
 order by created_at desc;
```

---

## Rollback

**Deployment rollback** is the first move in any production incident. Redeploy the last good build:
Amplify console → app → branch → an earlier successful build → **Redeploy this version**. (The
control chat can do the same with the AWS CLI `amplify start-job --job-type RETRY --job-id <id>`.)

**Code rollback** is a revert PR through the normal flow: revert on a branch, PR, `ci` green, merge.

Never patch production directly. Investigate afterwards, fix on a branch, verify, merge.

Because every route is either static or a stateless function, redeploying an older build is safe:
there is no in-flight session state to lose and no client-side migration to unwind. The cart lives in
the visitor's own `localStorage` and its stored schema is versioned, so an older build reads it
correctly.

**Environment variable rollback.** Changing a variable does not affect the running deployment until
it is redeployed. If a bad value is set, correct it and redeploy.

**Database rollback is separate and harder.** Redeploying an older build does not undo a migration,
and a migration that drops a column cannot be reversed by a deploy at all. Before applying any
destructive migration:

1. Confirm the Supabase backup schedule is active and note the latest backup time.
2. Prefer additive changes: add a column, migrate reads, drop it in a later release.
3. If a rollback is unavoidable, restore from backup and accept the data written since it.

---

## Post-deploy verification

Run against the production URL, in this order.

- [ ] `curl -sI https://peptologics.com` → 200, and every security header present
- [ ] `https://www.peptologics.com/` → 301 to `https://peptologics.com/`
- [ ] `curl -s https://peptologics.com | grep PL3` → product content is in the raw HTML
- [ ] Home page in a fresh browser profile → the disclaimer gate appears and blocks the page
- [ ] Accept the gate → the page becomes usable; reload → no flash of the gate
- [ ] `/api/health` → `database: reachable`, `channels.email: configured`
- [ ] Catalog lists 12 products with prices matching the client's list
- [ ] A product page returns 200; an invented slug returns a real **404**
- [ ] Submit one real test inquiry → order row created, email received, then delete the test row
- [ ] `/sitemap.xml` lists the product URLs; `/robots.txt` allows the site, disallows `/api/`, and names the sitemap
- [ ] `/cart`, `/inquiry`, `/inquiry/success`, `/not-eligible` all send `noindex`
- [ ] **Lighthouse ≥ 95** on Performance, Accessibility, Best Practices, SEO
- [ ] **Rich Results Test** passes on a product page and on the home page's FAQ
- [ ] Amplify and application logs clean, with no unexpected errors after the first traffic

The Lighthouse and Rich Results items need a Chrome CLI and a public URL respectively.
