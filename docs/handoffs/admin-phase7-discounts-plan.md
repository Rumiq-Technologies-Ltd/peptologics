# Admin Phase 7 plan: Discounts, Shopify-style (D35, D48)

Owner: control chat (plan) + one worker chat (code). Status: **approved 2026-12-02 (D48)**. Code: [Chat 20](./chat-20-admin-phase7-discounts.md). Phases 5 and 6 stay on staging until the owner says release; Phase 7 builds on top of them.

## What the site does today (checked 2026-12-02)

- The cart has a **coupon field**. Seven codes are **written in the code** (`src/features/cart/utils/coupon.ts`): one
  campaign code at 15% and six partner/referral codes at 10%. All take a percentage off the whole subtotal, have no
  end date, no usage limit, and one code per inquiry.
- **The codes are public**: the file ships to every visitor's browser, so anyone can read every code.
- The server recomputes the discount at submit time (never trusts the browser) and stores `coupon_code`,
  `discount_cents` and `total_cents` on the order. Both emails and the admin order page already show the discount.
- Changing a code needs a developer and a push.
- Live usage (orders not hidden, codes only, no customer data read): one inquiry with the 15% campaign code in August;
  none of the six partner codes used so far.
- The site has **no shipping figure** (the shipping line is text only) and **no customer accounts**.

## How Shopify discounts work, and what fits here

| Shopify feature                                                                        | Fits this site?                   | Phase 7 proposal                                                                                                         |
| -------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Method:** discount **code** (customer types it) or **automatic** (applied by itself) | Yes                               | Both                                                                                                                     |
| **Type: amount off order**                                                             | Yes (what exists today)           | Yes                                                                                                                      |
| **Type: amount off products** (chosen products only)                                   | Yes                               | Yes: pick products (all strengths, or one strength)                                                                      |
| **Type: buy X get Y**                                                                  | Possible, more complex            | Later (Phase 7b), if wanted                                                                                              |
| **Type: free shipping**                                                                | No: the site has no shipping cost | Not possible until the site shows shipping costs                                                                         |
| **Value:** percentage or fixed amount ($ off)                                          | Yes                               | Both                                                                                                                     |
| **Minimum requirement:** none / minimum spend / minimum number of items                | Yes                               | All three                                                                                                                |
| **Customer eligibility:** all / customer segments / specific customers                 | Partly: no accounts               | All customers only (segments need the Customers phase)                                                                   |
| **Maximum uses:** total limit; one use per customer                                    | Yes (customer = email address)    | Both                                                                                                                     |
| **Active dates:** start and optional end; status Active / Scheduled / Expired          | Yes                               | Yes, plus **Turn off** at any time                                                                                       |
| **Combinations:** which discounts may stack                                            | Yes, but adds rules               | One discount per inquiry (the best automatic one, or the typed code if it is worth more) unless the owner wants stacking |
| **Reports:** times used, total discount given                                          | Yes                               | Per discount: uses, total discount, last used; link to its orders                                                        |
| **Compare-at ("was") price** on products                                               | A product setting, not a discount | Not in Phase 7 (ask)                                                                                                     |

## Design

1. **Storage:** one DynamoDB item per discount (`DISCOUNT#<id>`), a guard item per code so two discounts can never
   share a code, and a usage counter on the discount. "One use per customer" stores a usage item keyed by a **hash
   of the email** (no plain email in the discount data). Limits are enforced in the same transaction that creates
   the order, so two inquiries at the same moment cannot pass a limit of 1.
2. **Codes become private:** codes leave the browser bundle. The cart checks a typed code with the server
   (rate-limited, like the inquiry form), so a private code cannot be read from the site. Automatic discounts are
   public by nature and are sent with the catalog.
3. **The server stays the judge:** at submit time it re-checks dates, limits, minimums and products and recomputes
   the amount in integer cents. If a code stopped being valid between the cart and the submit, the inquiry still
   goes through without the discount, and the visitor is told plainly.
4. **Orders keep a snapshot:** code (or automatic discount name), type, value and the amount, so later edits to a
   discount never change past orders. Product discounts are split across the order lines.
5. **Admin `/admin/discounts`:** list (name/code, type, value, status, uses, dates) with filters; create and edit
   form like Shopify's (method, type, value, applies to, minimum, limits, dates); **Turn off** instead of delete;
   every change in Activity. Visitor-facing text: the discount's label in the cart and both emails.
6. **Moving today's seven codes:** copied into DynamoDB with exactly today's behaviour (same percent, whole order,
   no end date, no limit), so nothing changes for anyone using them. Then the code table is removed.

## Delivery and cost

- One work item, one push to staging (D43); owner tests on staging; release together with Phases 5 and 6 when the
  owner says, or after them.
- No new AWS services or permissions (same table; the site's role already covers it). A few items, cents a month.
- Risks: a wrong discount is visible to customers at once → Turn off, Activity log, and staff still price every
  inquiry by hand before anything is paid. Moving the seven codes is checked code by code on staging.

## Owner answers (2026-12-02)

1. **Owner only** manages discounts (hidden from Editors, server-enforced).
2. Types: **amount off order** and **amount off products**. Buy X get Y not now.
3. **One discount per inquiry** (the one worth more wins).
4. The **seven existing codes keep working** exactly as now.
5. Where customers see discounts: **A + B + C**.
   - **A Cart:** the discount line and new total (codes and automatic discounts).
   - **B Top strip:** a discount may carry an optional **announcement** (for example "15% off this week, use code
     RESEARCH2026"). While that discount is active it replaces the shipping line in the strip on every page; when it
     ends, is turned off or is used up, the strip **switches back to the shipping line automatically**.
   - **C Sale badge** ("10% off") on product cards, only for **automatic** discounts that cover that product.
   - **No crossed-out prices** and no price changes on product pages or in Google's product data.
6. **Wording reminder** on the Discounts screen next to the label, code and announcement fields (the table below).
7. The partner code `MO.BIOHACK` goes to the boss's question list; it keeps working until he answers.

## Wording rule (shown on the Discounts screen; applied by hand, no blocklist, D25)

| Safe                                                                  | Avoid                                                                                               |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| "15% off", "Sale", "Save $20", "Limited-time offer", "This week only" | Health or body words (weight, fat, muscle, skin, sleep, energy, recovery, anti-aging)               |
| "Bulk order savings", "Lab supply discount"                           | Results or benefits ("see results", "transform"), dosing words ("dose", "cycle", "stack", "inject") |
| Product names and strengths (`PL3 10 mg`)                             | "For you / your body", "safe", "FDA approved", "clinically proven", people using it                 |

Code names count as marketing text: plain codes like `RESEARCH2026` or `LAB15`. The compliance notices stay on every
page and are never hidden by a discount. The naming rule (D23, D25) applies to every discount field.
