# Chat 20: Admin (CMS), Phase 7: Discounts, Shopify-style (D35, D48)

Model: **Sonnet**. Branch **`feature/admin-discounts`** from the latest **`staging`** (`6173e2f` or later: Phases 5 and 6
are on staging, not on `main`).

**Git rules (D43, ADR-041): no pull requests, no GitHub Actions.** Commit freely on your branch. When the whole work
item is done and `npm run verify` passes, **ask the owner before pushing**. After the owner confirms, run
`npm run verify` again, then on `staging` run `git merge --no-ff feature/admin-discounts` with a message **without
`[skip-cd]`** and push **once**. Never push to `main`. Don't run `prettier --write` on `docs/handoffs/`.

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D23, D25, D27, D35, D39, D43, D46, D47, **D48**),
[admin-phase7-discounts-plan.md](./admin-phase7-discounts-plan.md) (the approved plan, including the wording rule),
`docs/admin.md`, `docs/database.md`, ADR-002 (integer cents), ADR-042, ADR-043,
`src/features/cart/utils/coupon.ts` (+ test), `src/features/cart/components/CouponField.tsx`,
`src/store/cart.store.ts`, `src/hooks/useCart.ts`, `src/features/cart/utils/cart.calculations.ts`,
`src/features/inquiry/**` (service, invariants, DynamoDB repository, both email templates, `InquirySummary.tsx`),
`src/features/admin/**` (products, content and staff are the patterns: commit helper, audit, role checks, nav),
`src/features/content/**` (the shipping line and the top strip), the product card components,
`src/lib/dynamodb/entities.ts`, the rate-limit service used by `/api/inquiries`.

**Naming rule (D23, D25):** the generic compound names behind PL3 and PL2 (and Elora's old name) and their short
forms must not appear in code, tests, fixtures, docs or file names. Use `pl3-*` / `pl2-*` / `elora-*` only.

**Real customer data:** never in commits, tests, fixtures, screenshots or logs. Emails in tests: `@example.com`.

**Give the owner a plan first (files, data shape, transaction design, API for the code check, which public surfaces
change, risks). Build only after approval.**

## Decisions (owner, 2026-12-02, D48): don't re-ask

1. **Owner only** manages discounts (`requireAdmin({ role: "owner" })`, `mutating: true`; hidden from Editors; an
   Editor gets the Owner-only page). The sidebar's "Discounts — Coming soon" item becomes live for Owners.
2. **Methods:** discount **code** and **automatic**. **Types:** amount off **order** and amount off **products**
   (chosen products: all strengths of a product, or one strength). **Values:** percentage or fixed amount.
   No buy X get Y, no free shipping, no customer segments.
3. **Requirements and limits:** minimum spend or minimum item count (or none); total-use limit; one use per customer
   (customer = normalised email, stored only as a hash); start date and optional end date; status Active / Scheduled
   / Expired / Turned off; **Turn off** instead of delete.
4. **One discount per inquiry:** the best applicable automatic discount, or the typed code if it is worth more. Tell
   the visitor which one applied.
5. **The seven existing codes keep working exactly as now** (same percent, whole order, no end date, no limit, same
   display forms). Move them into DynamoDB with a reviewed one-off script run on dev and staging (the control chat
   runs it on prod at release), then remove the code table. Codes must no longer ship in the browser bundle.
6. **Where customers see discounts:**
   - **Cart:** discount line and new total (exists; extend).
   - **Top strip:** a discount may carry an optional **announcement**. While it is active it replaces the shipping line
     on every page; when it ends, is turned off or used up, the strip **switches back to the shipping line
     automatically** (no staff action). If two active discounts have announcements, show one (say which rule).
   - **Sale badge** ("10% off") on product cards only for **automatic** discounts covering that product.
   - **No crossed-out prices, no change to product prices, product pages' price or Google product data.**
7. **Wording reminder** on the Discounts screen next to the label, code and announcement fields: the table from the
   plan. No blocklist (D25). The compliance notices are never hidden or replaced.

## What to build (see the plan's Design section)

- **Data:** `DISCOUNT#<id>` items (versioned, optimistic concurrency), a code guard item (unique code, normalised as
  today), usage counter, per-customer usage items keyed by an email hash (salted like the rate-limit hash). Limits
  enforced **inside the order's `TransactWriteItems`** with conditions, so concurrent inquiries cannot exceed a limit.
  Reads by key or Query (an index only if an access pattern needs it; say which). Never a Scan.
- **Code check:** the cart validates a typed code with the server (rate-limited, generic "not valid" for unknown,
  expired or used-up codes so codes cannot be probed for detail). The submit re-evaluates everything server-side; if
  the discount is no longer valid, the inquiry still goes through without it and the visitor is told plainly.
- **Order snapshot:** discount id, code or name, type, value and amount; product discounts split per line in integer
  cents (say the rounding rule). Existing orders keep working (`coupon_code` stays readable). Both emails and the
  admin order page show the applied discount.
- **Admin `/admin/discounts`:** list with status, uses and dates, filters; create/edit form (React Hook Form + Zod on
  client and server) mirroring Shopify's sections (method, type, value, applies to, minimum, limits, dates,
  announcement); report per discount (uses, total discount, last used, link to orders); Turn off / Turn back on;
  every change audited. Loading, empty, error, success and conflict states; keyboard and 375 px.
- **Revalidation:** saving or turning off a discount refreshes the public pages (about a minute, D39); a scheduled
  start or end must show within about a minute without a save (say how).
- **Docs:** `docs/admin.md`, `docs/database.md`, `docs/architecture.md`, `docs/api.md` (the code-check endpoint), a new
  ADR for discounts, `CLAUDE.md` only where now wrong.

## Out of scope

- AWS changes (control chat); running the migration on prod; buy X get Y; free shipping; customer segments; the
  Customers screen; crossed-out prices; lab-report data (paused).

## Tests and checks

- `npm run verify` passes.
- Unit: every evaluation rule (percent/fixed, order/products, minimums, dates, limits, per-customer, best-of-one,
  rounding, never negative), the seven migrated codes give exactly today's amounts, transaction conditions for
  limits, the strip switching back, badges only for automatic product discounts, Editor refused everywhere.
- Component: the discount form's validation and success; the cart showing the applied discount and a rejected code.
- After the push, on staging: the seven codes give the same result as before; create an automatic product discount
  with an announcement and an end date a few minutes ahead, see the badge, strip and cart, then see all three
  revert after the end; a limit of 1 used twice; an Editor gets the Owner-only page. Test inquiries use
  `@example.com` addresses. Leave staging as it was (turn off test discounts).

## Report back

Commits, files changed, data shape, transaction design, verify output, staging checks, the migration script and how
the control chat runs it on prod at release, and anything else the control chat must do (expected: nothing in AWS).
