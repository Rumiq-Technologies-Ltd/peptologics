# Admin (`/admin`)

The admin is a Shopify-style back office for staff (D35, ADR-038). **Phase 1 is the foundation:**
sign-in, the layout, roles and the audit log. **Phase 2 is Products** (below, ADR-039). **Phase 3 is Orders**
(below, D41). **Phase 4 is Lab reports** (D42) and **Phase 5 is Content** (D46, ADR-042). The extras arrive in
phase 6.

It runs on **staging and on developer machines**. The production gate was removed in Stage 4 (ADR-038), so on production it turns on as soon as the control chat sets the three Cognito settings and `INQUIRY_DATA_STORE=dynamodb` on `main` at the cutover (date set by the control chat). Until then live answers `/admin` with a 404.

## When it is on

`/admin` is on only when **all** of these hold (`src/lib/admin/enabled.ts`):

| Condition                                                                                                        | Why                                                  |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `NEXT_PUBLIC_COGNITO_USER_POOL_ID`, `NEXT_PUBLIC_COGNITO_CLIENT_ID` and `NEXT_PUBLIC_COGNITO_DOMAIN` are all set | Nothing to sign in to otherwise. None is a secret    |
| `INQUIRY_DATA_STORE=dynamodb`                                                                                    | The audit log and every later phase live in DynamoDB |

Otherwise `/admin`, `/admin/no-access` and `/api/auth/*` answer with the same 404 as any unknown URL.
There is no `ADMIN_ENABLED` variable: Amplify only passes a fixed list of variable prefixes to the
server, and this rule is stricter than a flag.

## Signing in

1. Go to `/admin`. Signed out, you are sent to `/api/auth/sign-in`, then to Cognito's login page.
2. Enter email and password, then the code from your authenticator app (TOTP).
3. Cognito sends you back to `/api/auth/sign-in-callback`, which sets the session and takes you to `/admin`.
4. **Sign out** (top bar) goes to `/api/auth/sign-out`, through Cognito, and back to the public home page.

There is **no sign-up**. `/api/auth/sign-up` is a 404 and no page links to one. Cognito enforces the
password rules, MFA and lockout.

### Callback URLs (registered on the Cognito app client)

| Environment | Sign-in callback                                                          | Sign-out callback                                                          |
| ----------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Staging     | `https://staging.d10n0qgtlyryh5.amplifyapp.com/api/auth/sign-in-callback` | `https://staging.d10n0qgtlyryh5.amplifyapp.com/api/auth/sign-out-callback` |
| Local       | `http://localhost:3000/api/auth/sign-in-callback`                         | `http://localhost:3000/api/auth/sign-out-callback`                         |

The origin is `NEXT_PUBLIC_SITE_URL`, so it must equal the site's real address on each environment
(staging: `https://staging.d10n0qgtlyryh5.amplifyapp.com`). The app client must be public (no secret),
use the authorization-code grant with PKCE, and allow the scopes `openid` and `email`.
`NEXT_PUBLIC_COGNITO_DOMAIN` is the managed-login hostname with no `https://`.

### Sessions

Tokens live in **httpOnly, Secure, `SameSite=Strict` cookies** set by the server. JavaScript on the
page never sees them, and nothing is in localStorage. The short-lived state and PKCE cookies used
during the round trip to Cognito are `SameSite=Lax`, which they must be: a browser does not send a
Strict cookie when Cognito sends the visitor back (ADR-038).

How long a sign-in lasts:

- **Access and ID tokens: 30 minutes.** `src/proxy.ts` refreshes them with the refresh token as you
  browse, so staff are not interrupted.
- **Refresh token: 7 days.** This is the setting on the Cognito app client (staging is already at
  7 days; the production app client must be set to 7 days too before the live release). After 7 days staff sign in
  again with their password and an MFA code. Cognito's sign-in page cannot skip MFA on a remembered
  device, so the owner chose "stay signed in for 7 days" instead: sign in once, stay signed in on
  that browser for a week.
- **The cookies: 7 days, kept when the browser closes.** `src/lib/admin/sessionCookies.ts` sets an
  explicit `Max-Age` of 7 days on the token cookies (still httpOnly, Secure, `SameSite=Strict`), so
  they are persistent cookies that never outlive the token inside them. The library's own default is
  one year, so without this the cookie would stay for a year after the token had died. The
  short-lived state and PKCE cookies keep their own 5 minutes and Lax.
- **The 7 days count from sign-in.** A refresh rewrites the refresh-token cookie with the same
  value; the proxy leaves an unchanged refresh token alone (`cookiesAfterRefresh`), so browsing does
  not restart the cookie's clock. If refresh-token rotation is ever switched on in Cognito, the new
  token is set as a new cookie.
- **Role changes and turning someone off** still take effect within 30 minutes, when the access
  token is next refreshed (the Staff screen also signs the person out everywhere). Signing out
  clears every token cookie.

If the Cognito refresh-token validity is changed, change `ADMIN_SESSION_MAX_AGE_SECONDS` to the same
number of days.

## Roles

A role is a Cognito **group**, read from the `cognito:groups` claim.

| Group    | Role   | Can                                                                                                                                      |
| -------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `owner`  | Owner  | Everything, including staff, the activity log, lab reports, discounts, settings, legal text and compliance notices                       |
| `editor` | Editor | Products, orders and the marketing content. No staff, no activity log, no lab reports, no discounts, no legal text or compliance notices |
| neither  | none   | Signs in, then sees **No access**                                                                                                        |

An Editor who opens an Owner-only page (by link or by typing the address) sees **Only the Owner can open this page**, with a link back to the admin home (`/admin/owner-only`, D47). Someone in neither group sees **No access**.

A person in both groups is an Owner. The sidebar hides what a role cannot use, but **the server
enforces it**: every page, server action and route calls `requireAdmin({ role })`.

## How staff are added

By an Owner, on the **Staff** screen (`/admin/staff`, Phase 6, D47, ADR-043). The control chat no longer needs to
do it in Cognito, though that still works.

1. **Invite someone:** an email and a role (Owner or Editor). Amazon Cognito creates the user and emails the
   invitation with its own temporary password. The site never sees or sets a password or an authenticator code.
   They sign in, set a password and their authenticator app at first sign-in.
2. The invitation comes from **Amazon Cognito's default sender (`no-reply@verificationemail.com`, 50 a day), not from
   SES**, so ask the person to check their spam folder. Site emails (inquiries, the contact form) stay on Amazon SES.
3. The temporary password lasts **3 days** (pool setting). If it has expired, the row shows **Invited**: use
   **Send invitation again** (Cognito's own `RESEND` option; audited as `staff_invite_sent_again`).

**The list** shows only email, role (Owner / Editor / none), status (Invited / Active / Turned off) and created
date. Nothing else is read from Cognito into the page or the logs.

**Change role** (Owner ↔ Editor) and **Turn off** ask first. Both also **sign the person out everywhere**, but a
change takes effect **within 30 minutes**: the access token they already hold stays valid until it expires (the
confirm step says so). **Turn back on** lets them sign in again. There is no delete in the admin.

**Guards, on the server** (the buttons are a courtesy): an Owner cannot change or turn off **themself**; the **last
enabled Owner** can never be demoted or turned off (a person in both groups counts as an Owner); the email is
validated and lower-cased; every call checks Owner and our own origin. Cognito has no transaction, so two Owners
acting in the same second could both pass the last-Owner check; the list is re-read right before each write.

**Audit** (Owner-readable on the Activity screen): `staff_invited`, `staff_invite_sent_again`, `staff_role_changed`
(old → new), `staff_disabled`, `staff_enabled`. The target is written as `<email> (<cognito sub>)`: the email keeps the
line readable after a person is renamed or removed, and staff emails are already the only personal data in the log.
Passwords and codes never reach the site, so they cannot be logged.

The site calls Cognito through its IAM role (no keys); the exact permissions are in
[deployment.md](./deployment.md#staff-management-cognito-permission).

## Design system and shell (D51, Phase 1)

The admin looks and behaves the same everywhere because every page is built from one set of parts. Light
and dark are made of tokens, not `dark:` classes: nothing in the shell, the shared components or the primitives
uses `dark:` (a test enforces it). See [Light and dark mode](#light-and-dark-mode).

- **Tokens** (`src/app/globals.css`): the site's tokens plus `disabled`, `info` and `neutral-pill`, and the admin
  type styles as classes: `admin-page-title`, `admin-section-title`, `admin-card-title`, `admin-label`,
  `admin-hint`, `admin-table-heading`, `admin-kpi`, `admin-data` (Plex Mono).
- **Primitives** (`src/components/ui`): `card`, `table`, `select`, `dropdown-menu`, `tabs`, `switch`,
  `radio-group`, `tooltip`, `alert`, on top of the existing ones.
- **Shared components** (`src/features/admin/components`): `AdminPage` (`list` = `max-w-6xl`, `form` =
  `max-w-4xl`) and `PageHeader` on every page; `StatusBadge`; `DataTable`; `FilterBar`, `SearchInput`,
  `StatusTabs`; `EmptyState`; `MetricCard`; `Field`, `FormSection`, `StickySaveBar`; `ConfirmDialog`;
  `RowActionsMenu`.
- **One status map** (`constants/statusTone.ts`): label and tone for every order, product, discount and staff
  status plus "No COA" and "Hidden". It is typed from the existing status types, so adding a status without
  giving it a tone is a compile error. Red is for destructive actions only; amber means attention.
- **`DataTable` is a set of composable server-safe pieces**, with no function props. The main cell holds a real
  `<Link>` (`DataTableRowLink`) whose `::after` covers the row (the row is `relative`), so the whole row is
  clickable with no JavaScript and keyboard users get an ordinary link. Anything else clickable in a row goes in
  `DataTableRowActions` or `DataTableInteractive` (`relative z-10`).
- **Toasts:** `notify.success / info / error` (`utils/notify.ts`); the admin root layout mounts the `Toaster`.
- **Reversible single-field choices** (`hooks/useReversibleAction`): the control shows the new value at once, the
  success toast (with **Undo**) appears only after the server confirms, a failure puts the previous value back
  with an error toast, and Undo runs the reverse through the same path.
- **Unsaved changes** (`hooks/useUnsavedChangesGuard`): compares the saved and current values, so it warns only
  after a real change. It covers the browser prompt and in-app links; the browser's Back button inside the app
  cannot be intercepted reliably in the App Router.
- **Shell:** a white 248px sidebar from `lg` (a drawer below it) with the groups Dashboard · Sales · Catalog ·
  Website · Administration (`constants/adminNav.ts`, role gating by `minRole`; a group with nothing visible
  hides its label), and a 56px top bar with the section name (taken from the path and the nav data, nothing
  more), "View site" and the user menu (email, role with one line on what it allows, Sign out). The
  full title lives in each page's `PageHeader`. "Home" is now **Dashboard** (the URL is still `/admin`).
- **`/admin/ui-kit`:** Owner only, and a 404 whenever `APP_ENV` is `production`. Not in the sidebar. It lists every
  primitive and shared component with its states for review on staging.

Pages keep their own tables, filters, forms and badges until their phase; Phase 1 changed their frame only.

## Light and dark mode

The admin (only) has three themes: **Light** (the default), **Dark** and **Follow my computer**. Pick one in the
Account menu (a "Theme" group) or in ⌘K ("Theme: Light / Dark / Follow my computer"). The public site, the Content
Preview, images, emails and the Cognito sign-in page stay light.

- **Where it is stored:** the cookie `admin_theme` (`light` | `dark` | `system`), one year, `SameSite=Lax`, path
  `/admin`, readable by script. Per browser; no database item. `src/lib/admin/theme.ts` owns the names and the
  cookie string.
- **No flash, no script:** the admin root layout reads the cookie on the server and renders `<html class="dark"
data-theme="dark">`, or `data-theme="system"`, or `data-theme="light"`. Changing the choice updates `<html>` at once
  (`ThemeProvider`) and writes the cookie. For "Follow my computer" the same dark tokens apply under
  `@media (prefers-color-scheme: dark)` when `data-theme="system"`: CSS only. No `next-themes`.
- **Tokens, not classes:** at the end of `globals.css`, `:root.dark` (and the identical system block) remaps the `ink-*`
  scale (it runs the other way), the `brand-*` tints and shades, the surfaces (`--ui-background`, `--ui-card`,
  `--ui-popover`), the primary and destructive buttons, the status colours and the few Tailwind palette colours the
  admin uses (amber, emerald, sky, red-700). Components use `bg-card`, `bg-popover`, `bg-primary`, `bg-image-well`,
  `bg-tooltip` and the `ink-*`/`brand-*` classes, so most need no theme code. `color-scheme` follows the theme.
- **The public site is untouched:** its `<html>` has neither the class nor the attribute, so none of the dark rules
  match. The surface variables default to the old values (`white`, the logo blue), so light looks exactly as before.
- **Contrast (WCAG AA):** `src/features/admin/theme/cssTokens.ts` lists every token pair and its minimum; the test in
  `theme.test.ts` fails below it, in both themes. The dark primary button is brand-600 with white text (6.4:1) and a
  1px brand-400 edge so the fill itself reaches 3:1 on a card. Red stays only for Erase personal data; amber for
  attention.
- **Stays light on purpose:** the Content Preview (`.admin-light` restores the light tokens, a test keeps the two in
  step), product photos and certificate previews (`bg-image-well` is a white tile in dark), emails and the sign-in
  page.
- **Logo:** `public/brand/peptologics-mark-dark.png` is the existing mark with its black lines and white node fills
  swapped for near-white and the card colour, blue unchanged. Only the admin asks for it (`BrandLogo darkMark`).
- **Toasts** follow the theme through `AdminToaster` (sonner's `theme` prop).

## Activity (Phase 6)

`/admin/activity`, **Owner only**. Reads the audit log (below), read only: **when**, **who** (staff email),
**area** (Products, Orders, Lab reports, Content, Staff, Sign-in) and **what** (the action and the item's name or
number, linked to its page where one exists; products show their name, staff changes show old → new role).

- **Month picker** (current month first, last 12), **person** filter (email contains) and **area** filter.
- **Paging:** 25 entries a page, "Older entries" continues where the page ended. The link carries an opaque
  cursor (the DynamoDB key, no personal data); the server refuses a cursor from another month.
- Every read is **one Query** on `AUDIT#<yyyy-mm>`, newest first. The filters are applied inside that partition and
  never cause a Scan. On a busy month a narrow filter may read several batches to fill a page (up to 5 queries,
  then it shows what it found with an "Older entries" link).

## Home summary (Phase 6)

The admin home shows, for Owner and Editor: **new inquiries in the last 7 days**, **inquiries still marked new**
(last 12 months), **active products**. The Owner also sees **the last 5 changes** (Editors never read the log).
Each figure is read on its own: if one read fails, that card says "unavailable" and the page still loads.
Reads: the order list for this and last month (existing `GSI1` Query), the existing new-order count, the
catalog Query. No new index and no scan.

## For developers: protecting a page, action or route

```ts
// A page or server action: redirects, 404s or throws as needed, returns the session.
const session = await requireAdmin({ role: "editor" });

// A server action or route that changes data: also refuses another site's origin.
const session = await requireAdmin({ role: "owner", mutating: true });

// A route handler that must answer 401/403 itself.
const result = await authorizeAdmin({ role: "editor", mutating: true });
if (!result.ok)
  return Response.json(
    { success: false },
    { status: result.reason === "unauthenticated" ? 401 : 403 },
  );
```

Rules:

- **Every** admin page calls `requireAdmin`. A layout's check does not stop its pages rendering.
- `proxy.ts` only redirects signed-out visitors and refreshes cookies. It is not the security boundary.
- `/admin/**` is dynamic, `no-store`, `noindex`, disallowed in `robots.txt` and not in the sitemap.
- It has its own root layout (`src/app/admin/layout.tsx`), so none of the public site's chrome, disclaimer
  gate or cart loads. The public site lives in the `(site)` route group; URLs are unchanged.
- The CSP on `/admin` is per-request and nonce-based (`src/lib/admin/csp.ts`, set in `src/proxy.ts`).

## Audit log

One DynamoDB item per admin action, in the same table as everything else:

| Item      | PK                | SK                     |
| --------- | ----------------- | ---------------------- |
| Audit log | `AUDIT#<yyyy-mm>` | `<ISO timestamp>#<id>` |

Attributes: `actor_email`, `actor_role` (absent if the person has no role), `action`, `target`,
`request_id`, `timestamp`. **The staff email is the only personal data.** One month is one Query,
oldest first. Phase 6 reads it back on the Activity screen and adds the `staff_*` actions (target `<email> (<sub>)`, `changes.role` old → new). Phase 1 records `sign_in`, `sign_out` and `access_denied`; Phase 2 adds the product
actions above, with a `changes` attribute (field to before and after) on each change. The app only ever adds items, never edits or deletes them. A failed audit write is logged
and does not block a sign-in. For a product change the audit item is part of the transaction, so a change
cannot happen without its record.

To read the log, query `PK = AUDIT#2026-11` in the DynamoDB console.

## Products (Phase 2)

`/admin/products` (Owner and Editor). Every change is checked on the server with
`requireAdmin({ role: "editor", mutating: true })` and written to the audit log in the same
transaction as the change.

**List (D51, Phase 3).** Status tabs with counts (All, Active, Out of stock, Archived), one toolbar (search by
name or web address, Category, Sort) and a table: thumbnail, name (a real link; the whole row opens the
product), web address, strength, price, status badge, Featured and a "…" menu (Edit, View on site, Lab
reports for the Owner, Archive or Restore). The filters live in the address
(`?status=&category=&q=&sort=`), so a filtered list can be shared or reloaded. The server sends the whole
list (about thirty products) and filters it. An info line says which products the home page shows: the
first three featured active ones in display order (D32). Archived rows are muted.

- **Featured, Archive and Restore** save at once through `useReversibleAction`: the row shows the new value
  straight away, the toast (with **Undo**) appears only after the server confirms, and a failure puts the
  old value back with an error toast. There is no confirm dialog (all three are reversible). Undo of an
  archive restores the status the product had: an out-of-stock product goes back to out of stock, not to
  active. Only the row being saved shows a spinner.
- **Reorder.** The Reorder button works on the All tab with no search or category filter, sorted by
  display order; otherwise it is disabled with a tooltip saying why. Reorder mode shows a handle and the
  position on every row, with **Save order** and **Cancel**; leaving with an unsaved order asks first.
  Drag with a pointer, or with the keyboard on the handle: Space or Enter picks up, the arrow keys move,
  Space or Enter drops, Escape cancels, and each step is announced to screen readers. "Move to top" and
  "Move to bottom" in a row's menu do the same without dragging. Nothing is saved until **Save order**.
- **Whole-order save** (`setProductOrderAction` / `products.setProductOrder`). The browser sends the ids in
  their new order. The server requires them to be exactly the current catalog (archived products
  included), otherwise it answers "The product list changed while you were reordering. Reload." (code
  `LIST_CHANGED`). Position `i` gets display order `(i + 1) × 10`; only products whose number changes are
  written, each guarded by its version, in **one transaction** with **one** `product_reordered` audit entry
  (target `catalog`; `changes.order` lists the names of the products that moved, before and after, first
  ten). An unchanged order writes nothing. More than 99 changed products is refused ("too many products to
  reorder in one step"). The public pages are refreshed as for any product change. The earlier
  one-step up/down action was removed.

**Add and edit** (`/admin/products/new`, `/admin/products/[id]`). One Zod schema is used by the form and
by the server action. Two columns from `lg`: **Basic information**, **Pricing & specification** and **Photo** on
the left; **Publishing** (Status, and Featured as a switch), **Web address** and a collapsed **Advanced**
(Display order, "usually set by dragging in the product list") on the right. A Save bar appears once a value has
really changed (always on a new product) and leaving with unsaved changes asks first. Saving shows the toast
"Product saved."; adding goes to the product's page with "Product added.". The "…" menu in the header has View
on site, Lab reports (Owner) and Archive or Restore, with the same Undo pattern as the list. The web address is suggested from the name and vial size (`bpc-157-10mg`) and can
be edited. Cost per mg is worked out on save and never typed. The price is typed in dollars and stored as
cents.

**Archive and restore (D37).** There is no hard delete. Archive sets the status to `archived`: the
product leaves the shop, the sitemap and search, and Restore brings it back. **Out of stock also hides a
product from the shop**, as it always has; there is no "sold out" label.

**Two people editing.** Every product has a `version`. A save carries the version it was opened with; if
someone else saved first it is refused with "This product changed since you opened it. Reload."

**Web address changes (D26).** The old address keeps a permanent redirect, stored in DynamoDB as a
_retired slug_ (see [database.md](./database.md)). It points at the product, not at a slug, so a product
renamed twice still lands on its current page in one hop. A retired slug can never be taken by another
product; the product itself may take it back. The older redirects in `next.config.ts` stay there for now
and are served first. **Do not reuse the address of a product that was renamed earlier:** a
`next.config.ts` redirect beats the page, so a live product on that address would be unreachable. Moving
those redirects into this store is a follow-up after Stage 4.

**Going live.** The product page is rendered on every request, so an edit, archive, restore, new product
or slug change shows on the next request, with no build (ADR-039). An archived or unknown product is a real
404 and a retired address is a 308. `/products`, `/`, `/lab-testing` and the sitemap are cached for up to one
minute at the edge, so they can show an old price for up to a minute; the save refreshes them at the origin.

**Images.** Staff pick a JPEG, PNG or WebP of up to 5 MB, square or nearly square (width over height
between 0.9 and 1.1), 600 to 4000 pixels a side. The browser sends it straight to S3 with a presigned
PUT that is signed for exactly that type and size. The server then reads it, checks it by content, and
re-encodes it as a WebP of at most 1200 pixels, which strips metadata and fixes the format, and stores
it under `products/`. Only `products/*` is served, through CloudFront. Existing `public/products/*` paths
keep working: `image_url` is either `/products/<file>` or `<NEXT_PUBLIC_MEDIA_BASE_URL>/products/<file>`, and nothing else (no other host, no `//host/...`); the form and the server action check this with one rule. Without the two media variables,
upload is off and the form says so.

**Audit actions.** `product_created`, `product_updated` (each changed field as before and after; price in
cents), `product_archived`, `product_restored`, `product_reordered` (one entry per whole-order save, see above) and
`product_image_uploaded`. There is no customer data in any of them.

**Settings.** `NEXT_PUBLIC_MEDIA_BUCKET_NAME` and `NEXT_PUBLIC_MEDIA_BASE_URL`. No new variable prefix.

## Orders (Phase 3)

`/admin/orders` and `/admin/orders/[orderNumber]` (Owner and Editor, D35, D41). Every page calls
`requireAdmin({ role: "editor" })` and every change `requireAdmin({ role: "editor", mutating: true })`.
Customer data is shown only inside `/admin`. **What the customer asked for is read-only:** lines,
quantities, prices, coupon and contact details cannot be edited, and the admin sends no email to
customers. Orders are completed outside the website.

**List.**

- Columns: order number, date, customer, items, total, status, and an **Email problem** badge.
- Newest first. It reads whole months from the `ORDERS#<yyyy-mm>` partition of `GSI1`: this month first,
  and **Load older orders** reads one more month each time (up to 60). It never scans the table.
- Status, search and **Show hidden** filter the months on screen, so they are instant. Searching by
  name or email covers only the months loaded; the page says so. Typing a whole order number
  (`PL-001032`) also offers a link that opens it whatever its month, because that lookup uses an index.
- The email badge means a notification is still `pending` or `failed`: one Query on the open-notifications
  index, matched to the orders shown. A `skipped` email (email is off, as on staging) is not a problem and
  shows on the order's page only.
- The admin home shows the number of `new`, visible orders over the last 12 monthly partitions, linking to
  `/admin/orders?status=new`.

**Order page.** Customer (email and phone are `mailto:` and `tel:` links), address, the customer's notes,
when they acknowledged research-use-only; the lines with subtotal, coupon, discount and total; the email
status of each notification (sent, failed, pending or skipped, with time and attempts, never the message or
the provider's error); the status changer; staff notes; and Mark as test / spam.

**Status.** `new`, `contacted`, `confirmed`, `cancelled`, `completed`. Staff can move an order to any of them,
in any order. Each change is audited as from and to.

**Staff notes.** Internal, plain text, up to 2000 characters, cleaned with `sanitizeMultilineText`. Each note
records who wrote it and when. Notes cannot be edited or deleted. They are never shown to the customer or
included in any email.

**Mark as test / spam.** Sets `deleted_at` (a soft delete, D37 spirit): the order leaves the default list.
**Show hidden** brings it back with a Hidden label, and **Restore** removes `deleted_at`. There is no hard delete.
Both ask for confirmation.

**Two people editing.** Orders carry a `version` (absent = 0). A status, hide or restore carries the version it
was opened with; if someone else saved first it is refused with "This order changed since you opened it.
Reload." Adding a note needs no version, because notes only add.

**Times.** The business's time zone is not recorded, so every time is shown in **the viewer's own zone**, with
the zone's short name (the browser's: for example `GMT+5`), and the exact UTC time in the tooltip. The server
renders UTC inside `<time dateTime>` and the browser switches to local time, so there is no hydration
mismatch. Times are stored and sorted in UTC.

**Audit actions.** `order_viewed` (who opened which order number, because the page shows personal data),
`order_status_changed` (from and to), `order_note_added` (the note's id, never its text), `order_hidden` and
`order_restored`. `target` is the order number. **No customer data is in any audit item.** Each change and its
audit item are one `TransactWriteItems`.

**Opening an order by its number.** Orders carry `GSI2PK = ORDERNO#<number>`, set when the order is created
(`buildOrderItems`). Orders that already exist in a table need a one-off backfill:

```bash
node scripts/backfill-order-number-index.ts --table peptologics-staging            # dry run (default)
node scripts/backfill-order-number-index.ts --table peptologics-staging --apply
```

It touches only order items without the key, sets only that attribute, and is safe to repeat. It uses one
Scan, once, which is fine for a one-off. It never prints customer values. The Stage 4 copy needs no backfill.

## Lab reports (Phase 4)

`/admin/lab-reports` and `/admin/lab-reports/[productId]` (**Owner only**, D42). Every page calls
`requireAdmin({ role: "owner" })` and every change `requireAdmin({ role: "owner", mutating: true })`. The
nav item and the home card show only to an Owner; an Editor who opens the URL is sent to **No access**, as
for Settings. The Owner can add any type of report, including one issued to another company (no lab
verification, D27).

**List.** Every product with its current report count, laboratory (or "Other company") and a **No COA**
badge. Search by name or address, and an **Only products with no lab report** filter (the home card links
to it). Archived products are listed too: they can hold reports but do not appear on `/lab-testing`.

**Product page.** Current reports, the Previous certificate, and the Archived list. Each report shows its
lab, code, lot, purity and file.

- **Add report:** laboratory (Axiom, Bioviridian, or another company's report), code, lot, purity and
  optionally a file. No file means link-only, as PL3, PL2 and Elora are.
- **Edit:** lot, purity and file only. The lab and code never change: add a new report instead.
- **Archive** (a soft delete, no hard delete, D37 spirit) and **Restore**, each behind a confirm dialog. A
  restored report is a current report again.
- **Set as previous:** only an archived report, only where `getPreviousReport()` would show it (every report
  has a file hosted here and the product has reports from both labs), with an optional button label (up to
  60 characters, default "Previous certificate"). Setting one sends the old previous report back to the
  archive, in the same transaction. To stop showing it, archive it.

**Rules the form and the server both enforce** (`utils/coaRules.ts`, `validation/coaReport.schema.ts`):

- **Code format by lab.** Axiom `^AX-\d{4}-\d{4}-[A-Z0-9]{4}$` (for example `AX-2026-1759-FVQU`); Bioviridian
  `^COA\d{4}$` (for example `COA9409`). Both were tested against every code in the published reports and needed no
  widening. The code is stored **exactly as typed**, apart from trimming spaces: it is never re-cased.
- **Purity as the lab states it:** 0 to 100 with up to two decimals and `%`, optionally followed by one
  bracketed note, at most 80 characters ("99.78% (mean of the two components)").
- **No accreditation claims.** The word "accredited" (any form) and ISO/IEC 17025 are refused in the lot,
  purity and previous label. Neither laboratory is accredited.
- **PL3, PL2 and Elora are link-only.** A file on any `pl3-*`, `pl2-*` or `elora-*` product is refused (D22, D25, D46).
- **One report per product per lab code**, archived ones included (restore it instead of adding it again).
- A verified report needs a code, lot and purity; a report with no lab code must have a file.
- Reports attach to an existing product by id.

**Files.** The same flow as product photos: the browser PUTs to `uploads/<uuid>` with a presigned URL signed
for the exact type and size; the server then checks the object by its bytes and moves it to `coa/<uuid>.<ext>`,
served through CloudFront. A **PDF** must start with `%PDF-`, be at most 10 MB and have been uploaded as
`application/pdf`; it is stored **unchanged**. An **image** (JPEG, PNG or WebP, at most 20 MB and 4000 px on the
longest side) is re-encoded to WebP with sharp. Everything else is refused. The 15 files already in
`public/coa/` stay there: a report's file is either a site path `/coa/<file>` (existing files only) or a media
address `<NEXT_PUBLIC_MEDIA_BASE_URL>/coa/<uuid>.pdf|webp`. No other host is accepted. The compute role and
both media bucket policies need `coa/*` (Put/Get for the role; CloudFront `GetObject` for the bucket policy).

**Two people editing.** Reports carry a `version`. A change carries the version it was opened with; if someone
else saved first it is refused with "This report changed since you opened it. Reload."

**Audit actions.** `coa_report_added`, `coa_report_updated` (each changed field as before and after),
`coa_report_archived`, `coa_report_restored`, `coa_previous_set` and `coa_file_uploaded` (the stored key).
`target` is `<productId>#<reportId>`. Each change and its audit item are one `TransactWriteItems`, built by
the shared commit helper (`src/features/admin/services/adminCommit.ts`) that products and orders use too.

**Refresh.** `/lab-testing` keeps `revalidate = 60`, so a change shows within about a minute (the save also
refreshes the origin's copy straight away). No rebuild webhook (D39).

**Not here (yet).** Changing what COAs are shown today (D27), the purity claim copy, a lab editor, bulk
upload, reading PDFs, and COAs on product pages.

## Content (Phase 5)

`/admin/content` lists the editable pages and their sections; `/admin/content/<page>/<section>` is one
section's form (D46, ADR-042). **Nothing else on the site is editable**: no layout, colours, menus, new
pages or Google text (titles, descriptions and share-card text stay in code).

**Who can edit what.** The server checks the role for each section, on its page and on every action:

| Sections                                                                                                                                       | Role           |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Home (top of page, how it works, analytical standards, FAQ), About, Contact intro, Lab testing intro, the shipping offer line, the footer text | Owner + Editor |
| The four legal pages (Privacy, Terms, Shipping & Payment, Research-Use-Only) and the compliance notices                                        | **Owner only** |

An Editor does not see the Owner-only sections in the list or on the home card, and an Editor who opens one
by its address is sent to **No access**.

**Saving.** A save is live at once. Public pages refresh within about a minute (they are cached for up to
`revalidate = 60`, as products are, D39). There are no drafts and no preview.

**Restore previous.** Each section keeps its last five versions. **Restore previous** (with a confirm step)
makes the version before the current one live as a new version; the text it replaces is kept, so pressing it
again swings back. The first save of a section keeps the original text from the code as version 0, so Restore
previous can always return to it. A version that no longer passes today's rules is refused, not restored.

**Plain text only.** Every field is trimmed and cleaned, has a length limit, and refuses `<` and `>`. Nothing is
rendered as HTML or Markdown. Lists have limits: the home FAQ keeps 1 to 20 questions; the four "how it works"
steps and the three standards figures are edit-only (the layout is built for those counts); about groups and
paragraphs, and legal blocks and items, have limits in `validation/sections.schema.ts`. Staff text is free: there
is deliberately no word blocklist (D25), so the naming rule (D23, D25) applies to staff by hand.

**Legal pages** are a title and a list of blocks: heading, paragraph (with an optional bold lead-in) and list
(bulleted or numbered). A few exact phrases link to the page they name when they appear in a paragraph or list
item: "Terms of Use", "Privacy Policy", "Research-Use-Only Policy", "Shipping & Payment" and "contact page".
Editing the phrase removes the link; no one can type a URL.

**The picture.** The home analytical-standards block has one picture. Staff pick a JPEG, PNG or WebP of up to
5 MB, 400 to 4000 pixels a side, not more than twice as wide as tall (or the reverse); the browser sends it to
S3 by presigned PUT, and the server checks it by content and re-encodes it as a WebP of at most 1600 pixels. It is
stored as `products/content-<uuid>.webp` (told apart from product photos by the name; CloudFront and the compute
role already cover `products/*`, so no AWS change). The picture that ships today stays at `/coa/bpc-157-10mg.webp`.
The home hero stays the 3D scene.

**Two people editing.** Every section has a `version`. A save carries the version it was opened with; if someone
else saved first it is refused with "This section changed since you opened it. Reload." and a button to reload.

**Size.** A section item holds its text and five earlier versions. A save whose serialized item would pass
300 KB is refused with a clear message (DynamoDB stops at 400 KB). Normal edits are far below it.

**If the data is missing or unreadable.** The page shows the text that ships in the code
(`src/features/content/constants/defaults.*.ts`) and a warning is logged. A missing item, an item that no longer
passes its schema, an unreachable table or a build that cannot read the table never blanks a page or fails a
build. The admin shows such a section as "saved text unreadable"; saving replaces it.

**Compliance notices** (Owner only) are one source for the footer, the product and inquiry pages, both
generated share images, the site-wide page tag (`compliance-notice`), the organization data and both
confirmation emails. The disclaimer gate's own text and the no-JavaScript notice are separate text and stay in
code.

**The FAQ** also feeds Google's FAQ data on the home page; both come from the same list, so they cannot differ.

**Audit actions.** `content_saved`, `content_restored` and `content_image_uploaded`. `target` is `<page>/<section>`
(or the stored picture key). A save or restore carries `changes` of version numbers only
(`version: {from, to}`, and `restored_from_version` for a restore): **no staff text goes into the log**. Each change and its
audit item are one `TransactWriteItems`, built by the shared commit helper.

**Settings.** None. Same table, same media variables, same prefixes.

## Discounts (Phase 7)

**Owner only** (D48, ADR-044). The sidebar item and every page and action check the Owner on the server; an Editor sees
**Only the Owner can open this page**.

**What a discount is.** A _method_ (a code the customer types, or automatic), a _type_ (amount off the whole order, or off
chosen products: every strength of a product, or one strength), a _value_ (percentage or fixed dollars), an optional _minimum_
(spend or item count, counted on the chosen products for a products discount), optional _limits_ (total uses; one use per
customer), a _start_ and optional _end_ (typed in your own time zone, stored as exact instants), and an optional _announcement_
for the top strip. No buy X get Y, no free shipping, no customer segments.

**Status** is worked out, not stored: **Active**, **Scheduled** (before its start), **Expired** (after its end), **Used up**
(limit reached) or **Turned off**. There is no delete: **Turn off** keeps the discount and its report, and **Turn back on**
reverses it.

**One discount per inquiry.** The best applicable automatic discount, or the typed code if it is worth more (a tie goes to the
code). The customer is told which one applied.

**Where customers see it.**

- _Cart and inquiry form:_ a discount line and the new total. Codes are checked with the server; a missing minimum is explained
  ("This code needs a minimum order of $X"), any other invalid code just says it is not valid.
- _Top strip:_ while a discount with an announcement is active it replaces the shipping line on every page. When it ends, is
  turned off or is used up, the shipping line comes back by itself within about a minute, no save needed. If two active discounts
  have an announcement, the one that **started most recently** shows, then the one with the lower id. The compliance notices are
  never hidden.
- _Product cards and rows:_ a "10% off" badge, only for an **automatic** discount of the chosen-products type that covers the
  product, with its condition when it has one ("10% off · orders over $100", "10% off · 3+ items"). No crossed-out prices, and
  prices and Google product data never change.
- _Emails and the admin order page:_ the discount's name and amount.

**The screen.** `/admin/discounts` lists every discount with status, value, uses, amount given and dates; filter by status,
method and a search of name or code. **Create discount** and each discount's page have the same form: method, code, the name
customers see, value, what it applies to, minimum, limits, dates and announcement. The edit page also shows the **report**: times
used, total discount given, last used. A wording reminder sits beside the name, code and announcement fields (the table in the
Phase 7 plan; applied by hand, there is no blocklist, D25). Changing a code frees the old one and claims the new one in the same
save; a code another discount already has is refused. A save while someone else saved first shows "changed since you opened
it. Reload." Every change is in the **Activity** log (`discount_created`, `discount_updated`, `discount_turned_off`,
`discount_turned_on`; the log holds the staff email and the discount's id and name, no customer data).

**Turn off asks first** ("Turn off RESEARCH2026? Customers can no longer use it."), as on the Staff screen; **Turn back on** is one click.
**Activity and the home page's Last changes** show a discount by its code (or its name when it is automatic), for example "Turned off
RESEARCH2026"; the id is only the link. The turn-off entry records `turned_off` false → true. The **admin home** has a Discounts card for the
Owner ("N active discounts", link to the list).

**Saving goes live in about a minute.** A save or Turn off refreshes the public pages straight away in the origin, and CloudFront
may hold a page for its own minute (D39). A scheduled start or end appears within about a minute with no save.

**Chosen products.** One strength is matched by the product's stable id (a rename does not break it); "all strengths" is matched
by name, so a strength added later is covered. If a chosen name or id no longer matches any active product, the list and the
discount's page show "No product named X any more — edit this discount".

**Customers and "one use per customer".** A customer is an email address, lower-cased with any `+tag` removed, stored only as a
hash, never as the address. A second address is a second customer, so this is a soft limit; staff still price every inquiry by
hand. Rotating `RATE_LIMIT_SALT` resets every such limit.

**If a limit is hit as the inquiry is sent** (two people at once, or it was just turned off) the inquiry still goes through, without
the discount, under the same order number, and the customer is told plainly.

**The seven original codes** were moved from the code into DynamoDB with `scripts/seed-discounts.ts` (see
[database.md](./database.md)); they behave exactly as before and are managed here now.

## Customers (Phase 8)

`/admin/customers` (**Owner and Editor**; ADR-045, D49). One customer per email address, built from inquiries. Two inquiries
from `Ada@x.com` and `ada+vip@x.com` are one customer (lower-case, trimmed, `+tag` removed: the discount rule). A second address
is a second customer.

**List.** One Query, sorted by last inquiry. Search by name or email, sort by last inquiry / number of inquiries / inquired total /
completed total, filter by tag. The filter is a plain form, so the address bar holds it. Customers whose orders are **all hidden**
as test or spam are left out unless "Show customers with only hidden orders" is ticked.

**Totals.** _Inquired_ is the count and estimated total of all inquiries; _completed_ is the count and total of orders marked
`completed`. Orders hidden as test or spam count in **neither**. They stay correct because every change that moves a total is one
transaction: a new inquiry, **any** status change (the customer's order link follows every status; the completed totals move to
or from `completed`), and hide or restore. The first and last inquiry dates count every inquiry, hidden ones included.
**Recalculate totals** (Owner, on the customer page) rebuilds them from the orders themselves.

**Customer page.** Contact details and latest address (from the newest inquiry; read-only: each order keeps its own copy), both
totals, every order (number, date, status, total, link; hidden ones marked), **tags** and **staff notes**. Each order page links
to its customer. Each visit is logged as `customer_viewed` with the customer's random id.

**Notes and tags** (Owner and Editor). One plain-text note, up to **2000 characters**, saved as a whole (an empty note clears it).
Up to **10 tags**, each up to **30 characters**: lower-case letters, digits, spaces, dashes and underscores. Both use the
customer's version, so two people saving at once get "Reload". The log records that a note or the tags changed (and the tag count),
never their text.

**Export to CSV** (**Owner only**; hidden from Editors, refused by the server). Asks first, then downloads the **current list filter**
with: name, email, phone, city, country, tags, inquiries, inquired total, completed orders, completed total, first and last
inquiry. No notes, no street address. Cells starting with `=`, `+`, `-`, `@` (or a tab or carriage return) get a leading
apostrophe so a spreadsheet never runs them as a formula; that includes phone numbers that start with `+`. Logged as "Exported
customers" with the **count only**. The file is only handed over once that entry is written.

**Erase** (**Owner only**). The confirm step names the customer, says it **cannot be undone**, and warns: staff notes on their
orders are kept (check them for personal details), "Also delete their emails from the company inbox", and "Database backups keep
data for up to 35 days". Erase:

1. deletes the customer's lookup guard, so a later inquiry from that email is a **new customer** with no history;
2. on every order of the customer replaces name, email, phone, address, apartment, city, state, ZIP, country and the customer's
   own inquiry note with `[erased]`, stamps `erased_at`, removes `customer_id`, deletes the order link and clears
   `error_message` on its notifications (a provider's error text can contain the address);
3. deletes the customer item and writes `customer_erased` with the customer's id and the number of orders.

Order numbers, lines and totals stay. The once-per-customer discount items (an HMAC of the email, no address) stay, so an
erased person cannot take a once-per-customer code again. If it stops halfway, run it again: each step only touches what
still holds data.

**Privacy page.** Not changed by this phase. Suggested lines to add via Admin → Content (Owner decides):

- "We keep your name, contact details and inquiry history so we can follow up on your inquiries and recognise returning customers."
- "You can ask us to erase your personal data. We will remove it from our records within [30] days; order numbers and totals
  we need for our own accounts may stay without your details."
- "Copies in our backups are deleted automatically within 35 days."

**Backfill.** Orders from before this phase get their customer from `scripts/backfill-customers.ts` (see
[database.md](./database.md)), run once per table before the build goes live there.

## Settings (Phase 9)

`/admin/settings`, **Owner only** (D50, ADR-046): hidden from Editors, who get the Owner-only page, and every action checks
the role on the server. Four groups, each saved on its own, live at once, refreshed on the public pages within about a minute
(`revalidate = 60`, D39). Every change is in Activity (setting, old → new; addresses only as staff or company emails, never
customer data). Where a stored value is missing, unreadable or the table cannot be reached, the site uses the value that ships in
the code (or Amplify): a setting can never blank a page, fail a build or lose an inquiry.

| Group                | What it holds                                                                                                                         | Falls back to                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **Store details**    | Contact email, phone (digits, spaces, `+ - ( )`, max 30), address (plain text, max 4 lines and 200 characters), reply-time line (120) | Contact email: `NEXT_PUBLIC_CONTACT_EMAIL`. Phone, address, reply-time line: nothing |
| **Email recipients** | 1 to 5 addresses that receive the new-inquiry and contact-form emails                                                                 | `INQUIRY_NOTIFICATION_TO` when the saved list is empty, invalid or unreadable        |
| **Pause inquiries**  | On or off, the owner's message (max 500), an optional end date-time                                                                   | Not paused                                                                           |
| **Compliance**       | Minimum age (18 to 99), research-use reminder in days (1 to 365)                                                                      | 21 and 30                                                                            |

On the Store details form, the contact email field shows the address in use (the saved one, else the Amplify one) as its placeholder and in a "Currently used on the site" line. It is not prefilled, so an untouched field saves nothing and the site keeps following Amplify.

**Where store details show** (an empty field shows nothing: no empty labels, no empty row):

- Contact email: footer, contact page, inquiry success page, not-eligible page, the contact form's failure message, and as the
  address named (and used as reply-to) in both confirmation emails. With no saved email, the confirmation emails keep today's
  behaviour (the first recipient).
- Phone: footer (a `tel:` link) and contact page. Address: footer and contact page, as typed. Both also in the Organization
  structured data (`telephone`, `address`), only when filled, with the same words as the footer. Neither is in emails.
- Reply-time line: contact page, inquiry page lead, inquiry success page, and both confirmation emails, where it **replaces**
  the built-in "within 24 hours" sentence. Empty keeps the built-in wording.

**Recipients.** The sending address stays in Amplify. A new list is saved only after a **test email** was accepted by SES for
exactly that list (order and letter case do not matter): the server writes a marker (`TEST#recipients`, for the version of the list it was made against, valid 15
minutes, TTL on `expires_at`); the save checks it, and its own version bump uses it up (nothing is deleted: the app role cannot
delete settings items). At most 5 test emails an hour (a global
bucket). Saving also asks for a confirm. "Accepted" is not "delivered": the screen tells the Owner to check the inbox. On a site
with email off (staging) the test answers "Email is off on this site" and writes nothing, so a new list cannot be saved there. On
every send, the services read the recipients (2.5 second timeout, then one retry of 1.5 seconds, so a cold start does not lose them) and fall back to `INQUIRY_NOTIFICATION_TO` on any error
(logged as a warning); the inquiry is never failed by it.

**Pause.** Turning it on needs a confirm. While on (and before its end time) the server refuses both forms: `POST /api/inquiries`
and `POST /api/contact` answer **503 `INQUIRIES_PAUSED`** with the owner's message, before the rate limit and before anything is
saved or sent (bots still get their silent success). The forms and pages show the owner's message in a calm state of its own.
Browsing, the cart and the admin keep working, and a banner on every admin page says inquiries are paused. The end time is
compared with the clock on every check, so it ends by itself with no save (pages follow within the minute). If the settings
cannot be read the answer is "not paused": an outage never blocks an inquiry.

**Compliance.** Saving shows a confirm pop-up naming the change ("Minimum age 21 → 18"), what it affects (the age gate, the age
wording on the legal pages and the not-eligible page) and these cautions:

- The Terms of Use and the Research-Use-Only Policy state the age from Settings **while they have not been edited in Content**.
  If the Owner edited one in Content, its text keeps its own number: the pop-up scans the edited legal pages for the old age and
  names them, and they must be updated by hand. (The Content screen shows the current age in an unedited legal page, so saving it
  never writes a stale number.)
- A change of the minimum age raises the acknowledgement version (`ack_version`), so **every visitor confirms again**; a change of
  the reminder days alone does not. The gate stores the version in the visitor's `pl_ruo_ack` record (`v`); a record under an older
  version no longer counts, in the gate and in the pre-paint script alike.

**For developers.** Public reads go through `getPublicSettings()` (cached per request) and `getSettingsService()`
(`getPause()`, `getRecipients()`, never throw). Client components get the compliance values from `ComplianceConfigProvider`
in `SiteDocument`, not from the server settings.

## Limits worth knowing

- Sign-out is a plain GET link, so another site could sign someone out. A nuisance, not a breach.
- Removing or turning off a user, or changing their role, takes effect at the next token refresh, within 30 minutes: the Staff screen also signs them out everywhere, but a token already issued stays valid until it expires.
- If Cognito's refresh-token rotation has a grace period, the proxy forwards the refreshed cookies
  into the same request so the refresh token is spent once per request, not twice.
