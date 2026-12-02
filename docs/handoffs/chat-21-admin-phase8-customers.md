# Chat 21: Admin (CMS), Phase 8: Customers, Shopify-style (D35, D49)

Model: **Sonnet**. Branch **`feature/admin-customers`** from the latest **`staging`** (`0cf8de2` or later: Phases 5–7
are on staging, not on `main`).

**Git rules (D43, ADR-041): no pull requests, no GitHub Actions.** Commit freely on your branch. When the whole work
item is done and `npm run verify` passes, **ask the owner before pushing**. After the owner confirms, run
`npm run verify` again, then on `staging` run `git merge --no-ff feature/admin-customers` with a message **without
`[skip-cd]`** and push **once**. Never push to `main`. Don't run `prettier --write` on `docs/handoffs/`.

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D35, D41, D43, D47, D48, **D49**),
[admin-phase8-customers-plan.md](./admin-phase8-customers-plan.md) (the approved plan), `docs/admin.md`,
`docs/database.md`, ADR-004, ADR-043, ADR-044, `src/features/inquiry/**` (service, DynamoDB order repository and its
transaction, invariants), `src/features/admin/orders/**` (list, detail, status changes, hide as test/spam, staff
notes: the patterns to copy), `src/features/admin/activity/**`, `src/features/discounts/**` (the email hash and `+tag`
rule to reuse), `src/lib/dynamodb/entities.ts`, `src/lib/admin/*`, `adminNav.ts`, the admin home summary.

**Naming rule (D23, D25):** the generic compound names behind PL3 and PL2 (and Elora's old name) and their short
forms must not appear in code, tests, fixtures, docs or file names. Use `pl3-*` / `pl2-*` / `elora-*` only.

**Real customer data:** this phase is all personal data. Never put real names, emails, phones or addresses in
commits, tests, fixtures, screenshots, logs, URLs or the audit log. Tests use invented people at `@example.com`.
Scripts print counts only.

**Give the owner a plan first (files, data shape, how totals stay correct, the index question, the export and erase
designs, risks). Build only after approval.**

## Decisions (owner, 2026-12-02, D49): don't re-ask

1. **Owner and Editor** see customers (list and page) and edit **notes** and **tags**. The sidebar's
   "Customers — Coming soon" becomes live for both.
2. **Export to CSV** and **Erase** are **Owner only** (server-enforced; hidden from Editors; an Editor gets the
   Owner-only page).
3. **Totals:** show **inquired** (count and estimated total of all inquiries) and **completed** (count and total of
   orders marked `completed`). Hidden (test/spam) orders count in neither.
4. **Customer-only discounts:** not now (a later phase).

## What to build

- **Customer identity:** one customer per email, normalised exactly like the discount rule (trim, lower-case, strip
  `+tag`). Store the hash as the key and the email (as last typed) as data. The URL uses an id, never the email.
- **Customer item** (`CUSTOMER#<id>`): name, email, phone, latest address (from the newest inquiry), first and last
  inquiry dates, counts and totals (integer cents), tags, version. Created or updated **in the same transaction that
  saves an inquiry**.
- **Totals stay correct** when an order's status changes (to or from `completed`) and when an order is hidden or
  un-hidden: update the customer in the same transaction as that admin change. Provide a "recalculate from orders"
  path (script and service) as the safety net. Say in your plan how the customer page finds its orders (a stored
  list of order ids, or an index) and why.
- **List:** one Query sorted by last inquiry, if possible on the existing `GSI1` as a sparse `CUSTOMERS` partition
  (like `DISCOUNTS`). Search by name or email, sort by last inquiry / number of inquiries / totals, filter by tag. No
  Scan. If you need a new index, say so in the plan (the control chat decides; it's a table change).
- **Customer page:** contact details, latest address, both totals, every order (number, date, status, total, link),
  staff notes (plain text, up to 2000 characters, like order notes), tags (short free tags, a limit per customer;
  say the limits). Each order page links to its customer.
- **Export (Owner only):** CSV of the current list filter: name, email, phone, city, country, tags, inquiry count,
  inquired total, completed count, completed total, first and last inquiry. No notes, no street address. Confirm
  step; audited as "exported N customers" (no personal data in the log); CSV formula injection guarded (cells
  starting with `=`, `+`, `-`, `@`).
- **Erase (Owner only):** confirm step that names the customer and says it cannot be undone. Replaces name, email,
  phone, address and the customer's own inquiry note on **all their orders** with an erased marker, removes the
  customer item's personal fields, keeps order numbers, lines and totals. Staff notes on those orders are kept but
  flagged in the confirm text ("check staff notes for personal details"). Audited as "erased a customer" with the
  customer id only. Say how you handle an order created by the same email after the erase (a new customer).
- **Backfill:** a TypeScript one-off script (dry run by default, idempotent, entities.ts builders) that builds customer
  items from existing orders; run on dev, then staging **before** the staging push. The control chat runs it on prod
  at release. Prints counts only.
- **Admin home:** a Customers card ("N customers, M new this month") for Owner and Editor.
- **Docs:** `docs/admin.md`, `docs/database.md`, `docs/architecture.md`, a new ADR (customers and erase), the privacy
  page is **not** changed (say if you think it should be, the owner decides).

## Out of scope

- AWS changes (control chat); running the backfill on prod; customer accounts or sign-in; marketing emails;
  customer-only discounts; editing a customer's contact details by hand.

## Tests and checks

- `npm run verify` passes.
- Unit: email normalisation, customer created and updated by an inquiry (same transaction), totals after status
  change and hide/un-hide, recalculation, search/sort/tag filter, notes and tags limits, export columns and formula
  guard, erase (all orders anonymised, totals kept, irreversible, new inquiry after erase), Editor refused on export
  and erase, nothing personal in audit entries or logs.
- Component: notes and tags editing, the export and erase confirm steps.
- After the push, on staging: backfill counts match the distinct emails; a new test inquiry (`@example.com`) creates
  or updates its customer; mark it completed and hidden and watch the totals; add a note and tag; export; erase the
  test customer and confirm its orders show the erased marker. Leave staging tidy.

## Report back

Commits, files changed, data shape, how totals stay correct, index decision, verify output, staging checks, the
backfill command for prod, and anything the control chat must do.
