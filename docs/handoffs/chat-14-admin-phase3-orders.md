# Chat 14: Admin (CMS), Phase 3: Orders (inquiries)

Model: **Sonnet**. Branch **`feature/admin-orders`** from the latest **`staging`**. One PR into `staging` (squash). Don't merge it yourself: the control chat merges. Live only after Stage 4 (D35).

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D35, D37–D41), `docs/admin.md`, ADR-038, ADR-039, `src/lib/admin/*`, `src/features/admin/**` (Phase 2 products is the pattern to copy), `src/lib/dynamodb/entities.ts` (orders, order items, notifications, `ORDERS#yyyy-mm` on GSI1), `src/features/inquiry/**`, `src/services/notification.service.ts`, `supabase/migrations/20260806100200_orders.sql` (the status CHECK), `scripts/migrate-supabase-to-dynamodb.ts`.

**Give the owner a plan first (files, data changes, risks). Build only after approval.**

## Decisions (owner, 2026-11-28, D41): don't re-ask

- **Who:** Owner and Editor both manage orders (D35). Every server action uses `requireAdmin({ role: "editor", mutating: true })`, and every page uses `requireAdmin({ role: "editor" })`.
- **Statuses:** the existing five: `new`, `contacted`, `confirmed`, `cancelled`, `completed`. Staff can move an order to **any** status (no enforced sequence). Every change is audited with from → to.
- **Staff notes:** an order has internal, staff-only notes. Each note records who wrote it and when, and can't be edited or deleted afterwards. They're never shown to the customer or included in any email.
- **No editing of what the customer asked for:** items, quantities, prices, coupon and contact details are read-only. Orders are completed outside the website (CLAUDE.md overview).
- **No emails to customers** from the admin. Follow-up stays manual.
- **Hide instead of delete (D37 spirit):** a **"Mark as test / spam"** action sets `deleted_at` (soft delete), which hides the order from the default list. A "Show hidden" filter brings it back, with a restore action. No hard delete.
- **Privacy:** customer data is shown only inside `/admin`. Audit items hold **no customer data**: the order number and changed fields only, and no customer data in a note's audit line either. Log `order_viewed` when a staff member opens an order's detail page (who, which order number), because it shows personal data.
- **Out of scope:** CSV export, bulk actions, editing orders, customer accounts, payments, and analytics/charts.

## What to build

1. **Orders list at `/admin/orders`, Shopify-style.**
   - Columns: order number, date, customer name, item count, total, status, and a notification badge if an email failed or was skipped.
   - Newest first. Filter by status; search by order number, customer name or email; a "Show hidden" toggle.
   - Read by month through the existing `ORDERS#yyyy-mm` GSI1 partition: the current month first, with "Load older" for earlier months. **Don't scan the table.**
   - An empty state, loading.tsx and error.tsx.
2. **Order detail at `/admin/orders/[orderNumber]`.**
   - Customer block: name, email (a `mailto:` link), phone (a `tel:` link), shipping address, the customer's notes, and when they acknowledged RUO.
   - Lines: product name, strength, quantity, unit price, line total; subtotal, coupon and discount, total.
   - Email status: the `NOTIF#` items (sent, failed or skipped, with time and attempts), with no message bodies.
   - Status changer: a select plus Save, with an optimistic lock (`version`) like Phase 2: "This order changed since you opened it. Reload."
   - Staff notes: a list plus an "Add note" box, max 2000 characters, plain text, sanitised with the existing helpers.
   - "Mark as test / spam" and "Restore", each with a confirm dialog.
3. **Home page card:** the admin home shows a count of `new` orders, linking to the list filtered by `new`.
4. **Nav:** flip "Orders" to available.
5. **Audit events:** `order_viewed`, `order_status_changed` (from/to), `order_note_added` (note id only, no text), `order_hidden` and `order_restored`. Each write and its audit item go in one `TransactWriteItems`, as in Phase 2.
6. **Data:**
   - Add `version` to orders (missing means 0).
   - Add staff notes as items under the order (`PK=ORDER#<id>`, `SK=NOTE#<iso>#<uuid>`), through `entities.ts`.
   - Keep `scripts/migrate-supabase-to-dynamodb.ts` valid for the Stage 4 copy. Supabase has no notes table and doesn't need one; copied orders start with none.
   - The compute role already has `Query`, `GetItem`, `PutItem`, `UpdateItem` and `TransactWriteItems` on the staging table. Say so if you need anything else.

- **Dates and times:** the business's own time zone isn't recorded anywhere, so show every date in **the viewer's own time zone** (formatted in the browser), with the zone's short name shown (for example "28 Nov 2026, 4:29 PM PKT"). Put the exact UTC time in a `title`/tooltip. Store and sort in UTC, as today. Keep the server-rendered list stable: render the UTC ISO string in a `<time dateTime>` and format it in a tiny client component, so there's no hydration mismatch.

## Tests and checks

- **Unit:** the status change and its version conflict, note validation and sanitising, hide and restore, the audit payloads containing no customer data, the month-by-month list reader and search.
- **Component:** the list filters, the empty state, the status changer, add note, the confirm dialogs, keyboard and 375 px.
- **e2e:** signed out, `/admin/orders` and an order detail URL redirect to sign-in.
- `npm run verify`, plus desktop and 375 px screenshots. Use only made-up customer data in screenshots and tests.

## Staging data you can use

`peptologics-staging` has the 21 orders copied from production on 2026-11-24, plus newer ones. **These contain real customer data:** don't paste it into the PR, screenshots, logs or test fixtures. The control chat's test order **PL-001032** ("Control chat test - please ignore") is safe to use in screenshots.

## Report back

Use the template in `00-README.md`. Include the PR link, the data changes, and anything not verified. The control chat verifies the signed-in flows on staging with the Owner account.
