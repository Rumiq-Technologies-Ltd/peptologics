# Chat 01: Replace `VERCEL_ENV` with `APP_ENV` (hotfix)

**Model:** Sonnet · **Branch:** `hotfix/app-env-flag` from `main` · **ADR:** ADR-032 · **Priority:** urgent

Read [00-README.md](./00-README.md) first. Its rules apply here.

## Why this is urgent

The site is hosted on **AWS Amplify**, not Vercel. `VERCEL_ENV` is set only by Vercel, so on Amplify it is **always undefined**. Three things depend on it:

1. `src/app/robots.ts:24`: `if (env.VERCEL_ENV !== "production")` serves `Disallow: /`. **Production is probably telling every crawler to stay out right now.**
2. `src/lib/env.ts:~100–125`: the two launch-critical production checks are skipped. These are the real-domain check for `NEXT_PUBLIC_SITE_URL` and the check that all email variables are present. Both checks exist because those failures already happened silently once (ADR-025).
3. The comments and `.env.example` describe a Vercel deployment.

## Scope

1. **Add `APP_ENV`** to `serverEnvSchema` in `src/lib/env.ts`:
   - `z.enum(["development", "staging", "production"]).optional()`. Unset means a local machine.
   - Remove `VERCEL_ENV` entirely.
   - Rewrite the doc comment: Amplify sets nothing like this for us, so we set it per Amplify branch ourselves. `NODE_ENV` can't tell staging from production; that reasoning still holds.
2. **Re-key both production refines** on `APP_ENV === "production"`. In the site-URL refine, replace the `.vercel.app` check with `.amplifyapp.com`, the Amplify default domain. Update the error text to match.
3. **`src/app/robots.ts`:** open to crawlers only when `env.APP_ENV === "production"`. Fix the comment.
4. **`.env.example`:** add `APP_ENV=` with an explanation. Remove the Vercel wording (lines ~14–16 and anywhere else). Keep the Resend and Supabase variables for now: the DynamoDB workstream and the SES workstream own those.
5. **`src/lib/security/clientIp.ts`:** the comment assumes one proxy (Vercel). Behind Amplify, requests pass through Amplify's CloudFront and then its compute layer. **The right-most `x-forwarded-for` entry may now be a CloudFront address shared by every visitor**, which would put every visitor in one rate-limit bucket.
   - You **can't verify this locally**. Don't guess a new rule.
   - Instead, add a temporary diagnostic, behind a flag or for one deploy, to the inquiry route. It should log **only** the number of `x-forwarded-for` entries and which of these headers are present: `x-forwarded-for`, `x-real-ip`, `cloudfront-viewer-address`, `x-amzn-trace-id`. **Never log IP values** (they are personal data, see the Logging section of CLAUDE.md).
   - Report back what is needed to read the result. The control chat will read the CloudWatch logs.
   - Update the comment to say the rule is unverified on Amplify.
6. **Comments mentioning Vercel** in `src/lib/logger/index.ts`, `src/app/api/vitals/route.ts`, `next.config.ts` and `src/lib/supabase/client.server.ts`: make them host-neutral, or say Amplify. Comments only; no behaviour changes in those files.
7. **Tests:** add or adjust unit tests so that:
   - robots is closed for `undefined`, `development` and `staging`, and open for `production`
   - each refine fires only for `APP_ENV=production`.
8. **ADR-032** in `docs/decisions.md`: `APP_ENV` replaces `VERCEL_ENV`, and why. Mark any earlier ADR that relied on `VERCEL_ENV` as amended by ADR-032. Don't rewrite it.

## Out of scope

- Supabase→DynamoDB (the DynamoDB workstream).
- Resend→SES (the SES workstream).
- The general docs sweep (the Docs workstream).
- Setting env vars in Amplify (control chat).

## Confirmed by the control chat (2026-11-23)

- **Live `https://peptologics.com/robots.txt` returns `Disallow: /`.** The site is blocked from search engines right now.
- Live `NEXT_PUBLIC_SITE_URL` is `https://peptologics.com`, so the site-URL refine will pass once it's re-keyed.
- The Amplify build spec passes only variables with these prefixes into `.env.production`: `SUPABASE_`, `RESEND_`, `INQUIRY_`, `CUSTOMER_`, `NEXT_PUBLIC_`, `REVALIDATE_`, `RATE_LIMIT_`. **Done 2026-11-23:** the control chat added `-e APP_ENV` to that list and set `APP_ENV=production` as a `main` branch variable. The next `main` build will pass it to the runtime. You don't need to change any build file. Other production variables are present: the Resend key, both senders, the recipient and the salt.

## Deployment hazard: report this, don't fix it

Once `APP_ENV=production` is set on the live Amplify app, the two refines turn on. If the live `NEXT_PUBLIC_SITE_URL` is an `*.amplifyapp.com` URL, or any email variable is missing, **the production build will fail**.

The control chat must check the live values and the Amplify build spec **before** this merges. Amplify passes env vars to a Next.js SSR server only if the build spec writes them into `.env.production`, so `APP_ENV` has to be added there too.

So: don't merge to `main` until the control chat confirms.

## Done when

- [ ] No remaining references to `VERCEL_ENV`, or to "Vercel" in code comments: `grep -ri vercel src next.config.ts .env.example` is empty
- [ ] Tests from step 7 pass, and `npm run verify` passes
- [ ] PR opened against `main`, labelled hotfix. **Not merged.**
- [ ] Report sent using the template, with **"Needs from AWS"** filled in:
  - `APP_ENV` value per branch (`main`=production, `staging`=staging; unset on developers' machines)
  - the build-spec line needed to pass `APP_ENV` to the runtime
  - how the diagnostic log will appear, so the control chat can find it
