# Admin Phase 8 plan: Customers, Shopify-style (D35, D49)

Owner: control chat (plan) + one worker chat (code). Status: **approved 2026-12-02 (D49)**. Code: [Chat 21](./chat-21-admin-phase8-customers.md). Phases 5–7 stay on staging until the owner says release; Phase 8 builds on top of them.

Staging note (owner, 2026-12-02): Vincent, MSK and Zarmeena were turned off on staging on purpose; on live the seed
creates all seven codes switched on.

## What the site has today (checked 2026-12-02)

- There are **no customer accounts**. Every inquiry stores the customer on the order: name, email, phone, address
  (street, apartment, city, state, ZIP, country) and an optional note.
- The admin lists **orders** only (Owner and Editor see them, with the customer's details). Nothing groups the
  orders of one person, so a repeat customer looks like a stranger each time.
- Live today: 26 inquiries not hidden, from 12 different email addresses (some are test inquiries).
- Customer emails are only stored on orders; the discount "one use per customer" item stores a hash only.

## How Shopify Customers works, and what fits here

| Shopify feature                                                                      | Fits this site?                                 | Phase 8 proposal                                                                        |
| ------------------------------------------------------------------------------------ | ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Customer list:** name, email, location, number of orders, amount spent, last order | Yes, built from inquiries                       | Yes. One customer = one email address (case and `+tag` ignored, like discounts)         |
| **Search and sort**                                                                  | Yes                                             | Search by name or email; sort by last inquiry, number of inquiries, total value         |
| **Customer page:** contact details, address, all their orders, totals                | Yes                                             | Yes, with links to each order                                                           |
| **Notes** on a customer                                                              | Yes                                             | Yes, staff-only, plain text, audited (like order notes)                                 |
| **Tags** (for example "wholesale", "repeat", "VIP")                                  | Yes                                             | Yes, a short list of free tags; filter the list by tag                                  |
| **Segments** (saved filters)                                                         | Partly                                          | Tag filter is enough now                                                                |
| **Customer-only discounts** (eligibility)                                            | Yes, after this phase                           | Later: "only customers tagged X" on a discount (Phase 7 left this out on purpose)       |
| **Export to CSV**                                                                    | Possible, but it is a copy of personal data     | Owner decision (question 4)                                                             |
| **Add or edit a customer by hand**                                                   | Little need: customers come from inquiries      | Edit notes and tags only; contact details stay as the customer typed them on each order |
| **Erase personal data on request** (privacy law)                                     | Needed                                          | Owner decision (question 5)                                                             |
| **Marketing consent, accounts, sign-in**                                             | No: the site has no accounts or email marketing | Not in Phase 8                                                                          |

## Design (proposal)

1. **One customer item per email** (`CUSTOMER#<email hash>`), kept up to date in the **same transaction that saves
   an inquiry**: name, email, phone, latest address, first and last inquiry date, number of inquiries, total value
   (integer cents). Hidden (test/spam) orders don't count. The list is one Query on an index sorted by last inquiry;
   no Scan.
2. **Backfill:** a reviewed one-off script builds the customer items from existing orders (dev, staging; prod by the
   control chat at release), dry run first.
3. **Admin `/admin/customers`:** list with search, sort and tag filter; customer page with details, orders, totals,
   notes and tags. Every change (note, tag, erase) in Activity, without copying personal data into the log.
4. **Order page** links to its customer; the customer page links to every order.
5. Personal data is never put in logs, URLs or tests; the URL uses an id, not the email.

## Delivery and cost

- One work item, one push to staging (D43), owner tests there; release later with or after Phases 5–7.
- No new AWS services or permissions; maybe one index on the existing table (cents a month). Say so before adding.

## Owner answers (2026-12-02, D49)

1. **Owner and Editor** see customers (list and page) and can edit notes and tags.
2. **Notes and tags**: both.
3. **Totals**: show both **inquired** (estimated totals of all inquiries) and **completed** (orders marked completed).
   Hidden (test/spam) orders count in neither.
4. **Export to CSV**: allowed, **Owner only** (confirm step, audited without personal data).
5. **Erase on request**: allowed, **Owner only** (confirm step that names the customer; irreversible; orders and
   totals kept, personal data removed).
6. **Discounts for tagged customers**: a later phase.
