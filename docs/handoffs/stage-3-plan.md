# Stage 3 plan: live email from Resend to Amazon SES (ADR-037)

Owner: control chat. Status: **switched 2026-12-01 12:30 PKT** (steps 1–3 done; owner confirmed Gmail Inbox with SPF/DKIM/DMARC PASS). Resend kept as rollback until 2026-12-15 (step 5).

## Goal

Live sends its 4 kinds of email (inquiry to the company, inquiry confirmation to the customer, contact message to the
company, contact confirmation to the visitor) through **Amazon SES in us-east-1** instead of Resend. Same addresses,
same content. The switch is two settings on the Amplify `main` branch plus a rebuild; switching back is the same.

## What the checks found (2026-12-01)

| Item                                 | State                                                                                                                                                                                                                                               |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SES account (us-east-1)              | production access **on**, sending on, status HEALTHY, 50,000/day, 14/s, 0 sent in the last 24 h                                                                                                                                                     |
| Account suppression list             | on for BOUNCE and COMPLAINT                                                                                                                                                                                                                         |
| Domain `peptologics.com`             | verified; Easy DKIM **SUCCESS**; custom MAIL FROM `mail.peptologics.com` **SUCCESS** (so SPF and DKIM both align for DMARC)                                                                                                                         |
| Configuration set `peptologics-prod` | sending on, reputation metrics on; event destination `problems-to-email` (bounce, complaint, delivery delay, reject, rendering failure) → SNS `peptologics-ses-alerts` (email subscription confirmed)                                               |
| IAM                                  | compute role `peptologics-amplify-compute-prod` (used by live) has `ses:SendEmail`/`SendRawEmail` on the domain + config set; trusts the us-east-1 app (Stage 2)                                                                                    |
| Code                                 | already on live: `INQUIRY_EMAIL_PROVIDER` (`resend` default / `ses`), `INQUIRY_SES_CONFIGURATION_SET` required with `ses`; SES client in us-east-1, credentials from the compute role (no keys). Both names pass the build spec (`INQUIRY_` prefix) |
| Tested before                        | staging sent both contact-form emails through SES on 2026-11-27                                                                                                                                                                                     |
| DMARC                                | `p=none` (unchanged by this plan)                                                                                                                                                                                                                   |

## Steps

1. **Settings** on Amplify branch `main` (branch level only): add `INQUIRY_EMAIL_PROVIDER=ses` and
   `INQUIRY_SES_CONFIGURATION_SET=peptologics-prod`. Keep `RESEND_API_KEY` for 2 weeks as the rollback.
2. **Rebuild `main`** (about 5 minutes, no downtime; the old build serves until the new one is live).
3. **Test on live:**
   - inquiry test "Control chat test – please ignore" with hello@ as the customer → company email + confirmation;
   - contact-form test the same way → company copy + visitor confirmation;
   - logs show `email_sent` / `customer_email_sent` / `contact_email_sent` / `contact_confirmation_sent`, and SES
     shows 4 sends;
   - owner checks the email headers in hello@: `dkim=pass` for `peptologics.com`, `spf=pass` for
     `mail.peptologics.com`, sent via `amazonses.com`;
   - optional: one test to an outside mailbox (for example a Gmail address the owner chooses) to check it lands in
     the inbox, not spam.
4. **Watch for 2 weeks:** the existing live alarm (send failures) and the SES alert topic (bounces, complaints).
5. **After 2 weeks and the owner's OK:** remove `RESEND_API_KEY` from `main`, remove Resend's DNS records from Route 53
   (listed first, never MX or root SPF), and the owner closes the Resend account.
6. **Docs (one push, `[skip-cd]` if docs only):** CLAUDE.md email lines, deployment.md, ADR-037 status, README log.

## Rollback

Set `INQUIRY_EMAIL_PROVIDER=resend` (or remove it) on `main` and rebuild: about 5 minutes. Resend stays configured
for 2 weeks.

## Cost

- SES: $0.10 per 1,000 emails. Under 10 inquiries a day ≈ 600 emails a month ≈ **$0.06/month**.
- One extra Amplify build: about $0.05. SNS alert emails: free at this volume.
- Saves the Resend plan if it is a paid one (owner to check).

## Risks

- **Spam placement at first:** a new sending service can land in spam for a few messages. Mitigated by aligned DKIM +
  SPF and the optional outside-mailbox test; rollback is 5 minutes.
- **A typo in a setting** fails the build (guardrails in `src/lib/env.ts`); live keeps the previous build.
- **Bounces/complaints** are suppressed automatically and reported to `peptologics-ses-alerts`.
