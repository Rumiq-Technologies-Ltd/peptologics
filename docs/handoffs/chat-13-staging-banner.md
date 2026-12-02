# Chat 13: "Test site" banner on staging

Model: **Sonnet**. Branch **`feature/staging-banner`** from the latest **`staging`**. One PR into `staging` (squash). Don't merge it yourself: the control chat merges. Small change: **no plan step needed unless something below is unclear**.

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, report template, D40), `src/lib/env.ts` (`APP_ENV`), `src/app/(site)/layout.tsx`, the header and announcement-bar components, `src/features/inquiry/components/InquiryForm.tsx`, `src/features/contact/**`.

## Why (owner, 2026-11-28, D40)

The owner filled the quote form on staging, saw the success page, and got no email, because staging has email off on purpose (`email:skipped`). Staging looks exactly like the live site, so this will keep happening. Make it impossible to mistake staging for the live site.

## What to build

1. **A site-wide banner on the public site when `APP_ENV === "staging"`**, and nowhere else. Production (`APP_ENV=production`) and local development without `APP_ENV=staging` show nothing, and ship no extra markup.
   - Text: **"Test site: inquiries and messages are saved but no emails are sent. Use peptologics.com for real orders."**
   - Place it above the announcement bar, so it's the first thing on the page.
   - Not dismissible. Visually distinct from the blue announcement bar: use the warning token from the design system. Readable at 375 px, `role="status"` or similar (it's informational, not an alert that interrupts).
   - Server-rendered from `APP_ENV`. No client JavaScript, no new environment variable (`APP_ENV` already passes the build spec).
2. **When email isn't configured,** the inquiry success page and the contact form's success message add one line: "Test site: no email was sent." Decide it on the server, from the same check the services use (`isEmailConfigured`, or the contact service's equivalent). Don't expose the check through a public API.
3. The admin (`/admin`) doesn't need the banner.

## Tests and checks

- Unit or component tests: the banner renders for `staging` and doesn't for `production` or an unset `APP_ENV`, and the success-page line follows the email-configured flag.
- `npm run verify`, plus screenshots at desktop and 375 px with the banner on.

## Report back

Use the template in `00-README.md`. The control chat verifies on staging after the merge.
