# API — PeptoLogics

> All four endpoints are implemented and documented in full.

---

## Response envelope

Every endpoint returns one of two shapes. Consistency matters more than any individual field choice.

**Success**

```json
{
  "success": true,
  "message": "Inquiry submitted successfully.",
  "data": {}
}
```

**Failure**

```json
{
  "success": false,
  "message": "Please check the highlighted fields and try again.",
  "code": "VALIDATION_FAILED",
  "errors": [{ "field": "email", "message": "Enter a valid email address." }]
}
```

`message` is always safe to show a customer. `code` is stable and safe to branch on. Stack traces,
SQL, table names and internal paths never appear in a response.

## Status codes

| Code | Meaning                                                  |
| ---- | -------------------------------------------------------- |
| 200  | Read succeeded                                           |
| 201  | Inquiry created                                          |
| 403  | Cross-origin request rejected                            |
| 404  | Resource not found                                       |
| 409  | A product on the inquiry is no longer available          |
| 422  | Validation failed, or the inquiry list was empty         |
| 429  | Rate limited. Includes a `Retry-After` header in seconds |
| 500  | Unexpected server error                                  |
| 503  | Inquiries are paused (`INQUIRIES_PAUSED`, D50)           |

## Endpoints

| Method | Path                   | Purpose                                                                                                                                                   | Auth                                       |
| ------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `GET`  | `/api/health`          | Liveness plus a database reachability check. No sensitive detail.                                                                                         | none                                       |
| `GET`  | `/api/products`        | Active catalog.                                                                                                                                           | none                                       |
| `POST` | `/api/inquiries`       | Create an inquiry.                                                                                                                                        | none, but same-origin + rate limited       |
| `POST` | `/api/discounts/check` | What a typed discount code is worth on this cart. Generic "not valid" for any invalid code (D48).                                                         | none, but same-origin                      |
| `POST` | `/api/contact`         | Send a message from the contact form (email only, nothing saved).                                                                                         | none, but same-origin + rate limited       |
| `POST` | `/api/revalidate`      | Purge the catalog cache after a price change.                                                                                                             | `Authorization: Bearer $REVALIDATE_SECRET` |
| `GET`  | `/api/auth/<slug>`     | Admin sign-in and sign-out (`sign-in`, `sign-in-callback`, `sign-out`, `sign-out-callback`). 404 when the admin is off (ADR-038, [admin.md](./admin.md)). | Cognito                                    |
| `POST` | `/api/vitals`          | Record one real-user speed measurement (ADR-031).                                                                                                         | none, but same-origin                      |

Detail — request shape, validation rules, every error response — is documented per endpoint below.

---

## `GET /api/health`

Liveness plus a real dependency check. Runs an actual one-row catalog query rather than a ping,
because that exercises the key, RLS, and the connection — which is what breaks in production.

```json
{
  "success": true,
  "message": "Service is healthy.",
  "data": {
    "status": "ok",
    "database": "reachable",
    "latencyMs": 41,
    "channels": {
      "email": "not_configured",
      "inquiryWrites": "available"
    }
  }
}
```

`channels` reports configuration surface, not secrets — useful for confirming a deployment picked up
its environment variables. Returns `503` with code `DEGRADED` if the database is unreachable, and
`UNAVAILABLE` on an unexpected failure. No versions, connection strings, or error messages are
exposed.

## `GET /api/products`

The active catalog. Not used by the site itself — pages read through the service layer in Server
Components, which avoids an HTTP hop to ourselves. This exists for monitoring and any future external
consumer.

| Query param | Values                                                            | Default       |
| ----------- | ----------------------------------------------------------------- | ------------- |
| `sort`      | `recommended`, `name-asc`, `price-asc`, `price-desc`, `value-asc` | `recommended` |
| `search`    | free text, matched against name in SQL, capped at 60 chars        | none          |

An unrecognised `sort` falls back to `recommended` rather than erroring — the value comes from a URL
and is untrusted. `search` is sanitised for invisible characters and its `ilike` wildcards (`%`, `_`,
`\`) are escaped, so searching for `%` matches nothing rather than everything.

Money is returned as `priceCents` (integer). `costPerMg` is a number, coerced once from the string
PostgREST sends for `numeric` columns, and is display-only. `isBlend` products should not show a
cost-per-mg figure — it divides price by total milligrams across several peptides and is not
comparable to a single-peptide product.

## Product pages and HTTP status

`/products/[slug]` is rendered on every request (`force-dynamic`, ADR-039). An unknown slug, and an
archived product, are a real `404`. (The earlier answer, `dynamicParams = false` with ISR, existed because
a cached `notFound()` was served with status `200`, a soft 404; see ADR-014. A dynamic page has no such
cache.) A **retired** slug (one a product had before staff changed it in the admin, D26) is a `308` with
`Location` set to the product's current page; if that product is archived it is a `404`. The old
redirects in `next.config.ts` are served before any of this. The share image
(`/products/[slug]/opengraph-image-<hash>`) follows the same rules. Its response is
`private, no-cache, no-store`, so CloudFront does not keep it.

## `POST /api/inquiries`

Creates an inquiry: one `orders` row, one `order_items` row per product, and one `notification_log` row
per notification channel — all in a single transaction (ADR-004). Both notifications are dispatched
after the commit and cannot affect the response.

### Headers

| Header            | Required | Notes                                                                 |
| ----------------- | -------- | --------------------------------------------------------------------- |
| `Content-Type`    | yes      | `application/json`                                                    |
| `Idempotency-Key` | yes      | UUID, generated once per form mount. A replay returns the same order. |

`Origin`, when present, must match `NEXT_PUBLIC_SITE_URL` — or its `www.` twin, since the site answers on both hosts — with the same scheme and port, otherwise the request is refused with `403`. A request with no `Origin` header is allowed; the other defences (validation, rate limit, idempotency) do not depend on it.

### Request body

```json
{
  "customer": {
    "name": "Ada Lovelace",
    "email": "ada@example.com",
    "phone": "+1 555 010 2030",
    "address": "12 Analytical Engine Way",
    "apartment": "Suite 4",
    "city": "Cambridge",
    "state": "MA",
    "zipCode": "02139",
    "notes": "Please send the COA for the current lot."
  },
  "items": [{ "productId": "uuid", "quantity": 2 }],
  "honeypot": "",
  "formElapsedMs": 42000,
  "ruoAcknowledgedAt": "2026-08-07T10:15:00.000Z"
}
```

**There is no price field anywhere in this schema.** Prices come from `products.price_cents`, read
server-side (ADR-005). Extra keys — `unitPriceCents`, `subtotalCents`, anything else — are stripped by
Zod and cannot influence what is stored. Verified: a payload claiming `1` cent for a $60 vial persisted
`6000`.

### Validation

| Field                | Rule                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `customer.name`      | required, 1–200 chars after sanitising                                                                                         |
| `customer.email`     | required, valid address, 5–254 chars, lowercased on the way in                                                                 |
| `customer.phone`     | required, 7–32 chars; digits, `+`, and common separators kept                                                                  |
| `customer.address`   | required, 1–300 chars                                                                                                          |
| `customer.apartment` | optional, ≤ 120 chars; empty becomes absent                                                                                    |
| `customer.city`      | required, 1–120 chars                                                                                                          |
| `customer.state`     | required, 2–100 chars                                                                                                          |
| `customer.zipCode`   | required, 3–20 chars                                                                                                           |
| `customer.notes`     | optional, ≤ 2000 chars; line breaks preserved, blank runs collapsed                                                            |
| `items`              | 1–25 entries, each `productId` a UUID and unique, `quantity` an integer 1–99                                                   |
| `honeypot`           | optional; **must be empty** — see below                                                                                        |
| `formElapsedMs`      | optional whole ms the form was open before send, measured in the browser; absent or under 3s is treated as automated (ADR-028) |
| `ruoAcknowledgedAt`  | optional ISO 8601 datetime; stored on the order                                                                                |

Every text field is trimmed and stripped of control, zero-width and exotic-space characters, then
re-measured — so 200 zero-width characters do not pass as a name. The bounds mirror the CHECK
constraints on `orders` exactly.

### Responses

**`201` — created**

```json
{
  "success": true,
  "message": "Your inquiry has been received.",
  "data": { "orderNumber": "PL-001004", "created": true }
}
```

`created: false` with an `orderNumber` means the key was replayed: the original order is returned and no
second notification is sent. `orderNumber: null` means the submission was suppressed as automated —
deliberately indistinguishable from success over the wire (ADR-021).

**Failures**

| Status | `code`                | When                                                                  |
| ------ | --------------------- | --------------------------------------------------------------------- |
| `400`  | `VALIDATION_FAILED`   | `Idempotency-Key` missing or not a UUID; body not JSON                |
| `403`  | `FORBIDDEN`           | `Origin` is not this site                                             |
| `409`  | `PRODUCT_UNAVAILABLE` | A requested product is not active — the whole inquiry is refused      |
| `422`  | `VALIDATION_FAILED`   | Field errors, with `errors[]` keyed by dotted path (`customer.email`) |
| `429`  | `RATE_LIMITED`        | 6th submission in 15 minutes from one hashed IP; sends `Retry-After`  |
| `503`  | `INQUIRIES_PAUSED`    | The owner paused inquiries (Settings); `message` is the owner's text  |
| `500`  | `PERSISTENCE_FAILED`  | The write failed. Nothing partial was stored                          |
| `500`  | `UNEXPECTED`          | Anything else. Detail goes to the logs, never to the response         |

A `409` refuses the submission rather than silently dropping the unavailable line: quoting a customer for
less than they asked for is worse than asking them to review the list.

### Rate limiting

Five submissions per 15-minute fixed window, keyed on a salted SHA-256 of the client IP — the raw
address is never stored. The IP is the right-most `x-forwarded-for` entry, the one our edge appended,
never the left-most, which the visitor controls (ADR-028). Counted after the spam filters and before pricing, so a bot costs nothing and a
replayed key still counts. If the counter itself is unreachable the check fails **open** (ADR-022).

### Spam handling

A filled honeypot, a missing `formElapsedMs`, or a dwell under 3 seconds returns `201` with
`orderNumber: null`, persists nothing, and sends nothing. Each is logged with its reason and no customer
data.

### Notification behaviour

`notification_log` gets a `pending` row per channel inside the order's transaction, then the outcome.
Both channels are email (ADR-023); there are two of them because they have different readers and fail
independently (ADR-027):

| Channel          | Recipient                  | Reply-to                 | Sender                                                  |
| ---------------- | -------------------------- | ------------------------ | ------------------------------------------------------- |
| `email`          | `INQUIRY_NOTIFICATION_TO`  | the customer             | `INQUIRY_NOTIFICATION_FROM`                             |
| `customer_email` | the address on the inquiry | first internal recipient | `CUSTOMER_CONFIRMATION_FROM`, falling back to the above |

The two run concurrently and each records its own outcome:

| Status    | Meaning                                                                  |
| --------- | ------------------------------------------------------------------------ |
| `sent`    | Provider accepted it; `provider_message_id` recorded                     |
| `failed`  | Provider rejected or timed out after 3 attempts on retryable errors only |
| `skipped` | Channel not configured — expected, not an incident                       |
| `pending` | Dispatch never completed. This is the dead-letter list                   |

A failed or skipped channel still returns `201`. The lead is saved either way, which is the entire point
of committing before notifying — and a confirmation that never reached the customer must not tell them
their inquiry failed when it did not.

A replayed `Idempotency-Key` notifies nobody a second time. The order already exists and was already
dispatched, so a replay would put a duplicate lead in the inbox and a duplicate confirmation in the
customer's.

## `POST /api/discounts/check`

What a discount code the visitor typed is worth on their cart (D48, ADR-044). Codes are private, so the cart asks here
instead of holding them. A courtesy preview: `POST /api/inquiries` judges the discount again from its own catalog read.

**Request** (`application/json`, same origin only): `{ "code": "lab10", "items": [{ "productId": "<uuid>", "quantity": 2 }] }`.
Items are checked like an inquiry's (1 to 25 lines, quantity limits). There are no prices; the server prices the lines from
the catalog and leaves out a product it no longer has.

**Responses**

| Status | Body                                                                                                     | When                                                                                               |
| ------ | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `200`  | `data: { valid: true, label, displayCode, discountCents }`                                               | The code is worth something on this cart. `displayCode` is the promoted spelling (`MO.BIOHACK`)    |
| `200`  | `data: { valid: false, message: "That code is not valid." }`                                             | Unknown, expired, scheduled, turned off or used up. All the same answer, so codes cannot be probed |
| `200`  | `data: { valid: false, message: "This code needs a minimum order of $X." }` or `"... at least N items."` | The code is real but the cart is below its minimum (the only reason that is explained)             |
| `400`  | `VALIDATION_FAILED`                                                                                      | Body is not JSON                                                                                   |
| `403`  | `FORBIDDEN`                                                                                              | `Origin` is not this site                                                                          |
| `422`  | `VALIDATION_FAILED`                                                                                      | The body does not match the shape above                                                            |
| `429`  | `RATE_LIMITED`                                                                                           | The 21st try in 15 minutes from one hashed IP (own bucket); sends `Retry-After`                    |
| `500`  | `UNEXPECTED`                                                                                             | Anything else. Detail goes to the logs, never to the response                                      |

Not checked here: a once-per-customer limit (the email is not known yet). The submit enforces it, and if a discount is no
longer valid the inquiry still goes through without it.

### Discount fields on `POST /api/inquiries`

The request still carries only the typed code (`couponCode`). The success `data` adds `discount` (`{ label, amountCents }` or
`null`) and `discountNotice` (`null`, or one of `dropped`, `code_invalid`, `code_used`, `code_outbid`, `unchecked`), which the
form turns into a fixed sentence on the confirmation page. The server applies the best automatic discount or the typed code,
whichever is worth more (one per inquiry; a tie goes to the code).

## `POST /api/contact`

Sends a message from the form on `/contact` (D33). **Email only: nothing is stored**, so there is no
database row and no `notification_log` entry; the company inbox holds the only copy. Two emails go out
through the same `sendEmail` dispatcher as the inquiry emails (Amazon SES).

`Origin`, when present, must be ours, exactly as for `/api/inquiries`. There is no `Idempotency-Key`:
there is nothing stored to deduplicate against, and the form disables its button while sending.

### Request body

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "message": "Do you have the 10 mg vial in stock?",
  "honeypot": "",
  "formElapsedMs": 12000
}
```

| Field           | Rules                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------- |
| `name`          | Required, 1–100 characters after sanitising (control and zero-width characters removed, whitespace collapsed) |
| `email`         | Required, a valid address, up to 254 characters, no whitespace or line breaks. Lowercased                     |
| `message`       | Required, 10–5000 characters after sanitising. Line breaks are kept                                           |
| `honeypot`      | Must be empty. Not validated strictly, so a bot cannot tell which field caught it                             |
| `formElapsedMs` | Milliseconds the form was on screen. A missing value or one under 3000 counts as a bot                        |

The schema is `src/lib/validations/contact.schema.ts`, shared by the form and the handler.

### Order of checks

Same-origin → parse JSON → validate (`422`) → honeypot and dwell check → paused? (`503 INQUIRIES_PAUSED`) → rate limit (`429`) → send.
A submission that fails the honeypot or dwell check returns `201`, sends nothing and counts nothing,
and is logged with its reason and no visitor data.

### Rate limiting

Five messages per 15-minute fixed window per salted IP hash, in its **own** `contact:` bucket, so a
message never uses up an inquiry's allowance. Fails open if the counter is unreachable (ADR-022).

### Emails

| Email   | To                                                       | Reply-to                                                         | From                                                    |
| ------- | -------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------- |
| Company | recipients from Settings, else `INQUIRY_NOTIFICATION_TO` | the visitor                                                      | `INQUIRY_NOTIFICATION_FROM`                             |
| Visitor | the address the form was sent with                       | the public contact email from Settings, else the first recipient | `CUSTOMER_CONFIRMATION_FROM`, falling back to the above |

- The company email carries the name, email and message, HTML-escaped. Subject: `Website contact: <name>`.
- The visitor email is **fixed text**: it never repeats the name or the message, so the form cannot be
  used to send chosen text to an arbitrary address. It promises a reply within `INQUIRY_RESPONSE_HOURS`, or says the reply-time line from Settings when one is set.
- The company email is sent first, with the shared timeout and three-attempt retry. If it fails, nothing
  has been delivered, so the response is an error. If only the confirmation fails, the message was
  delivered, so the response is still `201` and the failure is logged.
- If email is not configured (no provider credentials, sender or recipient) the response is the same
  error. Nothing is stored, so a success would lose the message.

### Responses

| Status | Meaning                                                                                                     |
| ------ | ----------------------------------------------------------------------------------------------------------- |
| `201`  | Sent, or silently suppressed as a bot. `data` is `{ "received": true }`                                     |
| `400`  | Body was not JSON                                                                                           |
| `403`  | Cross-origin request                                                                                        |
| `422`  | Validation failed. `errors` lists `{ field, message }` for `name`, `email` and `message`                    |
| `429`  | Rate limited, with a `Retry-After` header in seconds                                                        |
| `503`  | `INQUIRIES_PAUSED`: the owner paused inquiries. `message` is the owner's text; nothing was sent             |
| `500`  | The company email could not be sent (or email is not configured). Message: "We couldn't send your message." |

## `POST /api/revalidate`

Purges the catalog cache at the origin. The catalog pages are statically rendered with a one-minute ISR window, which is the
right default and the wrong latency for a price correction — this makes the refresh immediate.

**Auth:** `Authorization: Bearer $REVALIDATE_SECRET`, compared in constant time. With no secret
configured the endpoint is closed, not open.

**Body:** optional. `{ "slug": "pl3-10mg" }` also purges that product page.

```bash
curl -X POST https://peptologics.com/api/revalidate \
  -H "Authorization: Bearer $REVALIDATE_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"slug":"pl3-10mg"}'
```

`/` and `/products` are **always** purged, with or without a slug. A price shows in three places — the
detail page, the catalog row, the home page's featured strip — and refreshing one without the others is
how a site ends up quoting two different prices for the same product.

| Status | `code`               | When                                          |
| ------ | -------------------- | --------------------------------------------- |
| `200`  | —                    | Purged. `data.revalidated` lists the paths    |
| `401`  | `UNAUTHORISED`       | Missing, malformed or wrong bearer token      |
| `405`  | `METHOD_NOT_ALLOWED` | `GET`, so a browser visit gets a clear answer |
| `422`  | `VALIDATION_FAILED`  | `slug` present but not a valid slug           |

A new product needs neither a build nor a purge: its page is rendered on request (ADR-039). On Amplify
this endpoint, like `revalidatePath`, clears the origin's cache only; CloudFront keeps a cached page for
its `s-maxage`, so the catalog pages can still show an old price for up to a minute. The admin's own
saves do not call this endpoint: they revalidate in-process.

---

## `POST /api/vitals`

Receives one Core Web Vitals measurement from a real visitor's browser, sent by
`WebVitalsReporter` with `navigator.sendBeacon`. Each valid report becomes one `web_vital`
log line; there is no database write.

**Request body** (JSON, at most 2 KB) — validated by `webVitalSchema`:

| Field            | Rule                                                     |
| ---------------- | -------------------------------------------------------- |
| `name`           | `CLS`, `FCP`, `INP`, `LCP` or `TTFB`                     |
| `value`          | Finite, ≥ 0; ≤ 60 000 ms, or ≤ 10 for CLS                |
| `rating`         | `good`, `needs-improvement` or `poor`                    |
| `id`             | web-vitals' page-load ID, 1–64 characters                |
| `navigationType` | Optional, ≤ 32 characters                                |
| `pathname`       | Starts with `/`, ≤ 200 characters. Never a query string. |

**Response** — always `204 No Content`, whether the report was accepted, malformed or
cross-origin. A beacon never reads the response, so detail would only help a prober.

**Log line** — `{"level":"info","event":"web_vital","metric":"LCP","value":1830,"rating":"good","pageLoadId":"…","navigationType":"navigate","pathname":"/products"}`.
Filter on `event = web_vital` in the host's log search; group by `metric` and `pathname`
and look at the 75th percentile, which is the figure Google ranks on.

Not rate limited: the worst abuse can do is add log lines, and a limiter would cost a
database round trip per beacon from every real visitor.

---

## SEO surfaces

| Path                               | What it is                                                              |
| ---------------------------------- | ----------------------------------------------------------------------- |
| `/sitemap.xml`                     | 9 static routes + 12 product URLs with real `lastmod` from `updated_at` |
| `/robots.txt`                      | Allows everything except `/cart`, `/inquiry*`, `/not-eligible`, `/api/` |
| `/opengraph-image`                 | 1200×630 brand card, generated                                          |
| `/products/[slug]/opengraph-image` | Per-product card with vial size and list price, prerendered for all 12  |
| `/icon`, `/apple-icon`             | 32×32 and 180×180, generated from the brand colours                     |

Structured data: `Organization` and `WebSite` site-wide, `FAQPage` on the home page built from the same
array the page renders, `Product` + `BreadcrumbList` on each product page. `Product` carries **no
`offers`** — nothing here is purchasable and claiming otherwise would put a "buy now" price into search
results for a research reagent (ADR-012).
