# Architecture Decision Record — PeptoLogics

Newest last. Each entry states the decision, why, and what it costs.

---

## ADR-001 — Products live in Supabase, not in a constants file

**Status** Accepted · Phase 1

`CLAUDE.md` requires it, and it is right: prices change, and a code deploy is the wrong mechanism for
a price change. The catalog is read server-side and statically rendered with a one-hour ISR window,
so there is no per-request query cost on the hot path.

**Cost** The build depends on Supabase being reachable, because `generateStaticParams` reads the slug
list at build time. It also means a product added after a deploy is not reachable until the next
build — see ADR-014, which supersedes the original mitigation here.

---

## ADR-002 — Money is stored as integer cents

**Status** Accepted · Phase 1

PostgREST serialises Postgres `numeric` as a **JSON string** to avoid IEEE-754 loss, so
`price numeric(10,2)` arrives in TypeScript as `"60.00"`. The options are then to `parseFloat` it —
reintroducing float error into subtotal arithmetic — or to thread strings through the whole
application. Integer cents arrive as `number` and stay exact through every multiplication and sum, in
both Postgres and JavaScript. It also makes `CHECK (subtotal_cents = unit_price_cents * quantity)` a
meaningful invariant.

Columns are suffixed `_cents` so the unit cannot be misread.

**Cost** Every display path must divide by 100. Contained to `src/utils/formatCurrency.ts`.

---

## ADR-003 — `cost_per_mg` is a stored generated column

**Status** Accepted · Phase 1

Every value on the client's price list is exactly `price / strength_mg`. Three options:

- Compute in the application — rejected. `CLAUDE.md` requires sorting and filtering in SQL, and
  "sort by best value per mg" is an obvious near-term feature. You cannot `ORDER BY` a value that
  only exists in JavaScript.
- A plain stored column — rejected. Two sources of truth; a price edit silently desyncs it.
- `GENERATED ALWAYS AS (...) STORED` — accepted. Postgres recomputes it on every write, it is
  physically stored so it is indexable and sortable, and it cannot be written directly.

Stored as `numeric(10,4)` so K-L-O-W's true 0.9375/mg stays honest; rounded to two places for display.

**Cost** PostgREST returns it as a string, so it is coerced with `Number()` once in
`product.mappers.ts`. Safe because the value is display-only and never enters money arithmetic.

**Open** A "cost per mg" for a multi-peptide blend is not comparable to a single peptide's. An
`is_blend` flag suppresses the figure for K-L-O-W.

---

## ADR-004 — Atomicity via a Postgres function, not application code

**Status** Accepted · Phase 1

The Supabase JS client cannot run multi-statement transactions over the REST API, so inserting one
`orders` row followed by N `order_items` rows is not atomic. A compensating delete on failure was
rejected — it is a distributed-transaction pattern that itself can fail, leaving exactly the orphaned
state it was meant to prevent.

Instead, a single `create_inquiry(payload jsonb)` function does both inserts inside one implicit
transaction, with `ON CONFLICT (idempotency_key) DO NOTHING` and a read-back. Called via `.rpc()`.

**Cost** Business logic in SQL, which `CLAUDE.md` discourages. Accepted narrowly: the function
performs no business decisions, only the atomic write the client library cannot express.

---

## ADR-005 — The server is the sole price authority

**Status** Accepted · Phase 5

The inquiry Zod schema contains **no price field at all**. The wire payload carries only
`{ productId, quantity }`. The service re-reads `price_cents` from `products` and computes every
subtotal itself.

This is structural rather than defensive: a tampered client cannot influence a price because there is
no field in which to send one. Validating a submitted price would be weaker — it would require the
check to be correct, where this requires nothing.

**Cost** One extra query per submission. Irrelevant at this volume.

---

## ADR-006 — Route Handler for inquiry submission, not a Server Action

**Status** Accepted · Phase 5

The endpoint needs a `Retry-After` response header for rate limiting, an `Idempotency-Key` request
header, and a documented public contract in `docs/api.md`. Server Actions give none of those
ergonomically. Client-side validation still shares the same Zod schema, so nothing is duplicated.

---

## ADR-007 — The second notification channel (dropped, ADR-023) ships as a deep link plus a null adapter

**Status** ~~Accepted~~ **Superseded by ADR-023** · Phase 5. Kept for the reasoning, which is what
made the removal an easy call: the null adapter meant nothing had to be unpicked.

Server-side sending through the Meta Cloud API requires Business Verification, a business
account with the provider, a registered number, a System User permanent token, **and an approved message template**.
The template is not optional here: free-form text is only permitted within 24 hours of the
_recipient's_ last inbound message, and the recipient is the company's own phone, which will never
message its own WABA number. So we are permanently outside that window.

Layered accordingly:

1. A `wa.me` deep-link CTA on the success page and in the footer. Zero credentials, works today, and
   it opens the 24-hour window as a side effect.
2. A service interface for that channel whose default is a **null adapter** — returns `{ skipped: true }`,
   logs once, records `status = 'skipped'`. The build, the tests, and the whole inquiry flow work
   with no credentials for that channel.
3. The Meta adapter, activated by env only, added later. Nothing else changes.

**Email is the authoritative channel.** No part of the launch waits on Meta.

**Cost** A deep link needs the customer to press send, so it is not a system notification. Acceptable
because it is additive — email already guarantees delivery.

**Noted, not adopted** A Telegram bot posting into a company group is roughly ten minutes of work,
free, with no approval, no templates and no 24-hour window. It is off-spec (`CLAUDE.md` named
that channel) so it has not been adopted unilaterally, but it would remove the entire Phase 6 dependency
chain if the client accepts it.

---

## ADR-008 — `cacheComponents` stays off until after launch

**Status** Accepted · _the cache-header measurement below was taken on the previous host; the site now runs on Amplify (ADR-033)_ · **revisited after launch and confirmed: it stays off permanently, unless the
site gains per-visitor content.** The reasoning below was written before there was a production
deployment to measure. Measured, it held: every route on the live domain serves
the previous host's `PRERENDER` cache header, so there is no per-request work for Cache Components to improve, and the
streaming it enables has nothing to stream on a site with no auth, no personalisation and a
client-side cart. Phase 10 is closed in `tasks.md` with that reasoning; reopen it if authentication,
an admin dashboard, or personalised content ever lands.

Enabling Next 16's Cache Components makes synchronous IO a **hard build error** in prerendered paths
— `new Date()`, `Math.random()`, `crypto.randomUUID()` — and requires `generateStaticParams` to
return at least one param, so a Supabase incident turns a routine deploy into a red build.

The payoff is streaming per-request personalisation into a static shell. This site has no auth, no
personalisation, and a client-side cart. There is nothing to stream. Plain `revalidate = 3600` plus
`generateStaticParams` already delivers CDN-served HTML, which is the actual requirement.

Adopting it later is mechanical **because** the disclaimer gate (ADR-009) and the cart (ADR-010) were
chosen so that nothing reads cookies or headers in the root layout. That is a deliberate property of
the design, not luck.

---

## ADR-009 — The disclaimer gate is a client overlay, not a cookie or a redirect

**Status** Accepted · Phase 3

The site must stay indexable. That single requirement eliminates the alternatives:

- **httpOnly cookie read in the root layout** — crawlers carry no cookie, so they always get the
  un-accepted branch. If that branch renders the gate instead of content, indexing dies. If it
  renders content anyway, the cookie bought nothing. It also makes every route dynamic, and under
  Cache Components `cookies()` inside a `use cache` scope throws outright.
- **`proxy.ts` redirect to `/disclaimer`** — every content URL 307s away. Nothing gets indexed.

So: `localStorage`, a client component, and a pre-paint inline script (the pattern Next.js documents
for preventing flash before hydration) that removes the gate for returning visitors before paint.

**How crawlability is preserved.** The server renders the complete page on every request. The gate is
a _sibling_ element covering it with a fixed scrim. Nothing is `display: none` or
`visibility: hidden` — the tempting pre-paint optimisation of hiding the page until acceptance is a
trap, because Googlebot renders with an empty `localStorage` and would therefore see every page
hidden. We accept a brief flash and keep the content honestly visible.

**No user-agent sniffing.** Serving different HTML to Googlebot is cloaking, which is a far larger
risk than the interstitial. Age and legal gates are a stated exception to Google's intrusive-
interstitial guidance.

**Residual risk** Visitors with JavaScript disabled see ungated content. Mitigated with a
`<noscript>` banner carrying the compliance statement. The client must accept this.

---

## ADR-010 — Cart is Zustand with `skipHydration`, persisting IDs only

**Status** Accepted · Phase 4

Zustand over Context + `useReducer` for the `persist` middleware alone — correct SSR rehydration is
subtle and worth not hand-rolling. `skipHydration: true` plus an explicit `rehydrate()` in an effect
is what prevents the hydration mismatch a naive `persist` setup produces.

`partialize` stores **only** `{ productId, quantity }`. No names, no prices. A price change in
Supabase therefore can never be shadowed by stale `localStorage`, and a product that is archived
simply fails to re-join and drops out of the list on next load.

Displayed subtotals are labelled estimates. The server recomputes authoritatively at submit (ADR-005).

---

## ADR-011 — Rate limiting in Postgres, not Redis

**Status** Accepted · Phase 5

A fixed-window counter table plus one atomic increment-and-test function. At this traffic it is
indistinguishable from Redis, and it adds no infrastructure, no vendor, and no secret.

IPs are hashed with a server-side salt before they touch the table. The counter needs a stable key,
not an identity, and a raw address is PII we have no reason to hold.

**Upgrade path** `@upstash/ratelimit` if traffic ever justifies it.

---

## ADR-012 — Product JSON-LD without `offers`

**Status** Accepted · Phase 7

`Product` structured data is emitted with `name`, `sku`, `description`, `brand`, and
`additionalProperty` for size and purity — but **no `offers` / `price`**. Attaching a priced `Offer`
asserts a purchasable offer, which is false: there is no checkout, and pricing is indicative until a
representative confirms it. It would also risk surfacing a research compound in shopping surfaces.

**Cost** No price-rich results in search. Correct trade for an inquiry-only site.

**Needs sign-off** Client and, ideally, counsel.

---

## ADR-013 — Body text uses the logo charcoal, not the prescribed `#111827`

**Status** Accepted · Phase 3

`CLAUDE.md` prescribes `#111827`. We use `#1E2124`, taken from the logo wordmark, so body copy
matches the mark directly above it. Contrast is 15.6 : 1 versus 16.7 : 1 — both AAA. This is the
only palette deviation and it is recorded here rather than applied silently.

---

## ADR-014 — `dynamicParams = false` on the product route, to get a real 404

**Status** Accepted · Phase 2

With `dynamicParams = true`, an unknown product slug is rendered on demand. Because that segment also
sets `revalidate`, Next treats the render as prerenderable and caches it — so `notFound()` renders
`not-found.tsx` but the response carries **HTTP 200**.

Measured, not assumed: against a production build, a never-before-requested slug returned
`200 OK` with `x-nextjs-cache: MISS`. Removing `loading.tsx` from the segment made no difference. A
nonexistent _route_ correctly returned 404, which isolated the cause to the dynamic segment.

That is a soft 404. `robots: { index: false }` from `generateMetadata` stops it being indexed, but the
status is still wrong, and Google reports soft 404s as errors.

Setting `dynamicParams = false` yields a real 404 for any slug outside `generateStaticParams`, while
the twelve known slugs still serve 200.

**Cost** `generateStaticParams` runs at build time only — ISR revalidates existing paths, it does not
discover new ones. So a product added to the database after a deploy 404s until the next build.
Acceptable for a curated twelve-product catalog, and noted in `deployment.md`.

**Not affected** Price changes. `revalidate = 3600` still refreshes data on existing pages, and
`POST /api/revalidate` forces it immediately.

---

## ADR-015 — Segment config values are inlined literals, not shared constants

**Status** Accepted · Phase 2

`export const revalidate` must be **statically analyzable**. Next cannot read an imported constant or
an expression — `revalidate = 60 * 10` is invalid, and importing `CATALOG_REVALIDATE_SECONDS` failed
the build with _"Invalid segment configuration export detected"_, with no indication of which export
was at fault.

So `revalidate = 3600` is written literally in each catalog route, with a comment, and
`constants/business.ts` carries a note explaining why the value is duplicated rather than shared. The
alternative — a constant that silently cannot be used where it is most needed — is worse.

---

## ADR-016 — The service-role key is optional in development, mandatory in production

**Status** Accepted · Phase 2

Requiring `SUPABASE_SERVICE_ROLE_KEY` unconditionally meant nobody could run the read-only catalog
without holding the most dangerous secret in the project. Making it optional unconditionally meant a
production deploy could silently ship with no write path.

So it is `.optional()` at field level, with a cross-field check that requires it when
`NODE_ENV === "production"`. `RATE_LIMIT_SALT` gets the same treatment against its development
default, since a public salt in production defeats the point of hashing.

`next build` sets `NODE_ENV=production`, so these checks fire at build time. That is intended: a
deploy missing either value should fail loudly rather than run degraded. The consequence is that a
local production build needs both set in `.env.local`.

Related: empty values are normalised to `undefined` before parsing. A variable declared but left
blank — `RESEND_API_KEY=` — is read as `""`, which Zod treats as present and failing `.min(1)`. Without
that step an ordinary "not configured yet" env file refuses to boot.

---

## ADR-017 — No route-level `loading.tsx` on statically prerendered routes

**Status** Accepted · Phase 3

`src/app/products/loading.tsx` and `src/app/products/[slug]/loading.tsx` were written, then **removed
after they were found to break their routes**.

**The symptom.** Both pages showed their loading skeleton permanently. Not a flash — the skeleton was
the final rendered state, in dev and in a production build, on a clean browser profile.

**What was measured.** For a route with a `loading.tsx`, the prerendered HTML contains three things:
the skeleton inside `<main>`, the real content parked in `<div hidden id="S:0">` at the end of
`<body>`, and a `$RC("B:0","S:0")` call that is supposed to swap the second into the first. In the
browser the swap never completed: `div[hidden][id^="S:"]` remained in the DOM, `<main>` still held the
skeleton, and `#site-root a[href^="/products/"]` counted **0**.

Isolated by elimination. The home page, which reads the same data through the same service but has no
`loading.tsx`, rendered perfectly — 12 products in place, zero hidden containers. Removing
`products/loading.tsx` and rebuilding made the catalog render correctly and immediately. Neither the
pre-paint script nor the hand-written `<head>` was responsible: disabling each in turn changed nothing.

**Why removing it is right rather than a workaround.** A route-level loading state is meaningless on a
statically prerendered route. `/products` and `/products/[slug]` are built at build time and served
from cache, so a visitor never waits on data — the HTML is already complete when it arrives. The
skeleton could only ever have been decoration, and here it was actively destructive.

**Phase 4 implication.** Adding search and filtering will read `searchParams` and make the catalog
dynamic, at which point a loading state becomes genuinely useful. Reintroduce it as a **scoped
`<Suspense>` boundary around the product list only**, not as a route-level `loading.tsx` — and verify
in a production build that content actually replaces the fallback before considering it done.

**Applied in Phase 4.** `/cart` was checklisted with a `loading.tsx` and shipped without one. It is the
same route class: a server read of the prerendered catalog, with nothing for the visitor to wait on.
Its one genuine wait is client-side — `localStorage` cannot be read until after hydration — so the
skeleton lives inside `CartView` and `OrderSummaryPanel`, gated on `hasHydrated`, where it is replaced
by definition.

**Also note:** an SEO consequence that pointed the same way. With the skeleton as the rendered state,
a JavaScript-rendering crawler would have seen "Loading the product catalog." instead of the products.
The content was in the HTML source, so an HTML-only crawler was fine, but the rendered view was empty.

---

## ADR-018 — `suppressHydrationWarning` on `<html>` is load-bearing

**Status** Accepted · Phase 3

The pre-paint script sets `data-ruo="ok"` on `<html>` before React hydrates. Without
`suppressHydrationWarning` on that element, React reports a hydration mismatch and — in Next's own
words — "recovers by client-rendering from the nearest error or Suspense boundary."

That recovery path is not benign. It discards inline-script corrections within the boundary, and it was
producing a visible console error on every page load. The attribute tells React to keep what the DOM
already contains and discard its own output for that one element, which is exactly the intent.

Diagnosed from the real console error rather than added prophylactically. Documented in
`node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md`.

**Related, and left as-is:** React also warns that a `<script>` rendered inside a component tree will
not execute on client-side navigation. That is accepted — the script only needs to run on an initial
document load, because after hydration the gate's state comes from the store rather than the DOM
attribute. The inline `<script dangerouslySetInnerHTML>` is the pattern Next documents for this.

---

## ADR-019 — Brand colours are taken from the vector logo, not estimated

**Status** Accepted · Phase 3, supersedes the estimates in ADR-013

The client supplied `peptologics logo.svg`, a true vector with four paths. Its three artwork fills are
exactly `#033291` (cobalt), `#222223` (charcoal) and `#1C2A4A` (deep navy).

The palette had previously been estimated from a compressed JPEG as `#1A3E9C`. The measured value is
noticeably deeper and more saturated, and it is the one now anchoring `brand-800`. Contrast on white
is **11.3 : 1**, better than the estimate.

`#1D4ED8` from `CLAUDE.md` is retained at `brand-600` as the interactive accent, which the client
approved. It sits above `brand-800` in luminance, so the scale stays monotonic.

**Asset handling.** The SVG's first path is an opaque white rectangle covering the whole canvas, which
would render as a white box on the dark footer. `public/brand/peptologics-badge.svg` is the same file
with that one path removed, giving genuine transparency; the original in `public/assets` is untouched.
The supplied PNG is `colorType 2` (RGB, no alpha) so it cannot serve that purpose.

---

## ADR-020 — The inquiry list joins against a server-passed catalog, never a client fetch

**Status** Accepted · Phase 4

The store persists product IDs and quantities only (ADR-010), so something has to supply the names and
prices the list displays. Three options were available: fetch `/api/products` from the browser, keep a
denormalised copy in `localStorage`, or pass the catalog the page already read down as props.

Props win on every axis that matters here. The catalog is twelve rows fetched once per prerender, so a
client fetch would add a round trip and a loading state to data the page is already holding. A
denormalised copy would reintroduce exactly the stale-price problem ADR-010 exists to prevent. And the
join is a pure function over data both surfaces already have, so `/products`, `/products/[slug]` and
`/cart` all stay statically prerenderable with no client-side database access — which the presentation
boundary in `eslint.config.mjs` forbids anyway.

**Consequences.**

- Any page that shows money must pass its catalog to the cart components. That is a real constraint,
  and it is why the mobile bar renders on `/products` (full catalog available) and not on the product
  detail page (one product).
- `reconcile`, which deletes lines whose product is missing, is only safe against a **complete** active
  catalog. It runs on `/cart` and nowhere else; a filtered or searched catalog would make it destroy
  lines the visitor still wants. The store method documents this.
- A withdrawn product needs no special handling: it produces no line, because there is nothing to
  render it from.

**Also decided here: `ProductRow` no longer wraps the whole row in a link.** Adding the quantity
stepper to a row-wide anchor would nest a `<button>` inside an `<a>` — invalid HTML, ambiguous to
assistive technology, and wrong in the keyboard order. The link now wraps the product name, with the
chevron as a second link on surfaces that have no controls. The featured strip loses edge-to-edge
clickability; that is the smaller loss.

---

## ADR-021 — A suppressed submission gets an ordinary success

**Status** Accepted · Phase 5. The dwell measurement is amended by ADR-028: it is now an elapsed time, not a timestamp.

Two signals mark a submission as automated: a filled honeypot field, and a dwell time under
`MIN_FORM_DWELL_SECONDS` (3s) between form mount and post. Either one means nothing is persisted and
nothing is sent.

**The response is still `201` with the same body a real submission gets**, differing only in
`data.orderNumber` being `null` — which the client uses to skip the reference block on the success page
and nothing else. A rejection would tell the author of the script exactly which check caught them, and
the next version would pass it. Silence costs an author of _legitimate_ automation nothing either,
because there is no legitimate automation posting this form.

Consequences accepted deliberately:

- **A false positive is invisible to the visitor.** Someone whose clock is badly skewed, or who somehow
  fills nine fields in under three seconds, is told "received" and is not. Mitigated by logging every
  suppression with its reason (`honeypot` / `dwell_missing` / `dwell_too_short`) and no customer data,
  so a pattern is diagnosable without retaining junk.
- **A missing `formStartedAt` is treated as a failed dwell check, not a pass.** Our own form always
  sends it, so omitting the field must not be an easier bypass than forging it.
- **`formStartedAt` is client-supplied and therefore forgeable.** A bot that backdates it by a minute
  gets through. This filter is aimed at the common case — a script that posts the instant it parses the
  page — and it is one of four layers, alongside the honeypot, same-origin, and the rate limiter.

The filters live in `InquiryService`, not the Route Handler, because "what do we do about a bot" is a
business rule and the route is meant to stay four checks long.

---

## ADR-022 — Rate limiting fails open

**Status** Accepted · Phase 5

If `check_rate_limit` throws — the database is unreachable, the function is missing — the service logs
`rate_limit_check_failed_open` and allows the submission.

The reasoning is that the counter lives in the _same database_ as the order it is protecting. If the
counter is unreachable, the insert that follows cannot succeed either, so failing closed would convert
one broken dependency into a second and less honest failure: a `429` telling the visitor they have sent
too many inquiries, when in fact we are down. Failing open lets the request proceed and fail, if it
fails, on its own terms — with the message that matches reality.

This is safe only because of that shared fate. If the limiter ever moves to separate infrastructure
(Redis, an edge KV), the trade reverses: an independent limiter being down would no longer imply the
write path is down, and fail-closed — or a local fallback — becomes the correct choice. Revisit this ADR
at that point, not before.

---

## ADR-023 — The second notification channel is removed; email is the only notification channel

**Status** Accepted · supersedes ADR-007 · requested by the client, 7 August 2026

The client's original brief asked for inquiries to reach the company by a second messaging channel **and** email. Email
was built first and works: a real submission during Phase 5 verification delivered through Resend on
the first attempt. That channel then required Meta Business Verification, a business account, a
registered number, a System User token and an approved message template — days of account work for a
second copy of a notification that already arrives.

The client's decision: drop it. This ADR records that, and what was removed.

**Removed**

- The second channel's service interface and the null-adapter branch in `NotificationService`.
- Six server env vars for that channel, its configured-check, its timeout constant, and its
  public number variable with the deep-link accessor.
- The `wa.me` deep-link buttons on the success page, the footer and the contact page, and every copy
  line promising contact over it.
- The second `notification_log` intent row: `create_inquiry` now writes one, for email
  (migration `20260807120000_create_inquiry_email_only`).
- That channel's runbook in `docs/deployment.md`, and Phase 6 in `docs/tasks.md`.

**Deliberately kept**

- `notification_log.channel` still accepts the second channel's value. A CHECK constraint permitting an unused value
  costs nothing, and re-adding a channel should not need a schema migration.
- `NotificationChannel` remains a union of one, and the dispatcher still loops over an array of
  channel results. Restoring a second channel is an adapter plus one array entry.

**Cost accepted** One contact path. If Resend fails for a lead, there is no second channel that might
still deliver — the mitigation is the `notification_log` dead-letter list, which records every failure
for manual follow-up. That was already the design; it now carries more weight.

---

## ADR-024 — The E2E suite intercepts the inquiry endpoint

**Status** Accepted · Phase 8

`e2e/inquiry-journey.spec.ts` drives the real browser through the real form and then
intercepts `POST /api/inquiries`, answering `201` itself.

The alternative — letting the request through — was rejected. Every run would write an
order to the client's production Supabase and send a real email to their inbox, on a
suite that is meant to be run freely and often. Seeding a separate test project would
mean maintaining a second database and a second set of credentials for one spec file.

What is lost is small and already covered elsewhere: the endpoint's own behaviour is
tested at the service level against fakes (`inquiry.service.test.ts`) and was verified
against the live database during Phase 5 — one order, two items, the notification row,
a real email delivered, replay returning the same order, the 6th submission rate-limited.

What is kept is the part only a browser can prove, and it is the part most likely to
break silently:

- the form assembles the correct items and quantities from the persisted list;
- an `Idempotency-Key` header is present and is a UUID;
- **no price field appears anywhere in the request body** — asserted by matching the
  serialised payload against `/price/i` and `/subtotal/i` (ADR-005);
- a double click produces one request, not two;
- the list is cleared and the reference is shown on the success page.

**Cost accepted** A change to the Route Handler's own contract — a renamed field, a
different status code — would not fail this suite. The service tests and the documented
contract in `docs/api.md` are what guard that, and a contract test against a seeded
staging database is the natural thing to add if the endpoint ever grows consumers
beyond our own form.

---

## ADR-025 — Production refuses to build with a fake site URL or no email channel

**Status** Accepted · Phase 9, after the first production deploy. Amended by ADR-032: the checks are keyed on `APP_ENV`, not the previous host's environment flag, and the fake host is `*.amplifyapp.com`. The wording below about the previous host is historical; **superseded by ADR-033** as to the host.

Both of these failed silently on the live site, and neither was visible from inside the
application:

1. `NEXT_PUBLIC_SITE_URL` was still the previous host's default URL, so every canonical link, Open
   Graph URL, sitemap entry, `robots.txt` host and JSON-LD `@id` named a host that was not
   the one serving the page. Nothing errored. The site simply told search engines it lived
   somewhere else.
2. The three Resend variables were unset in the previous host's production environment, so
   `isEmailConfigured` was false. An inquiry still saved, still returned `201`, and still
   showed the customer a confirmation with a reference number — and **nobody was told about
   the lead.** The `notification_log` row read `skipped`, which is the correct record of what
   happened and is invisible unless somebody queries it.

Both are now build-time errors in `src/lib/env.ts`.

**Why a build failure rather than a warning.** A warning in a build log is read once, by
nobody. Both failures produce a site that looks entirely healthy — 200s, correct pages, a
cheerful confirmation screen — while doing the wrong thing. The only moment either is cheap
to notice is before the deploy exists.

**Why the previous host's environment flag and not `NODE_ENV`.** A preview build also runs with
`NODE_ENV=production`. Keying on it would fail every preview deploy, where the previous host's default
URL is correct and Resend credentials are optional.

**What this changes about the email channel.** `docs/deployment.md` previously said email was
optional everywhere and degraded to `skipped`. That remains true for development and preview.
In production it is now mandatory: email is the _only_ notification channel (ADR-023), so a
production deployment without it is not a degraded site, it is a lead-collection form that
discards leads.

**Cost** A deploy now fails if the client rotates a Resend key and clears the variable, or
renames the domain without updating the variable. That is the intended behaviour: fail the
deploy, keep the last good one serving.

---

## ADR-026 — The hero's 3D model, and what it costs

**Status** Accepted · post-launch, at the client's request

The hero's right column was a "specimen card": four live catalog rows and a link. It is now a
WebGL amino acid built with `three`, `@react-three/fiber` and `@react-three/drei`.

**Why replacing the card was cheap.** The Featured products section renders the same rows, with a
full header, about 600px further down the same page. The card was largely duplicate content, so the
only real loss is a price above the fold.

**What it costs, measured rather than estimated.** The three.js bundle is **228 KB gzipped** — larger
than the rest of the application's client JavaScript put together. Three things keep that from
landing on anyone who does not see it:

- `next/dynamic` with `ssr: false`, so it is fetched after hydration and never blocks first paint.
- It is **absent from the prerendered HTML** and absent from every other route's chunk list —
  verified by loading `/inquiry` and listing the chunks it actually requests.
- The LCP element is still the `h1`: server-rendered text, outside any client boundary, in a hero
  whose right column reserves its space with a fixed aspect box so nothing shifts when the canvas
  arrives. Measured CLS from first paint: under 0.05.

**Three gates decide whether the loop runs at all**, and all three must be open: the section is on
screen, the tab is visible, and the disclaimer gate has been accepted. The third exists because on a
first visit the gate covers the page and marks `#site-root` inert (ADR-009) — animating behind a
modal the visitor cannot yet dismiss is the least useful work the site could do.

**`prefers-reduced-motion` is honoured by pausing the loop, not by slowing it.** The canvas switches
from `frameloop="always"` to `"demand"`, which still draws the initial frame — a still, lit pose
rather than a blank rectangle. An end-to-end test asserts the canvas is byte-identical a second apart.

**No environment maps, no HDR, no postprocessing.** `connect-src 'self'` means any drei helper
fetching an environment map from a CDN would be blocked at runtime, so the lighting is three real
lights. Bloom was declined: emissive materials on the brand-blue atoms read the same at hero scale
and cost neither a dependency nor a second render pass.

**Two things this broke, both fixed rather than worked around**

- `Container`'s `as` prop was typed `ElementType`. R3F augments `JSX.IntrinsicElements` globally with
  every three.js element, several of which type `children` as `never`, so `ElementType` resolved its
  children to `never` and the file stopped compiling. The prop is now a fixed union of sectioning
  elements, which is more honest about what a layout container accepts.
- The end-to-end suite became flaky. Each hero spec holds a live WebGL context at 60fps, and at the
  default worker count they starved unrelated specs — the inquiry submit intermittently never
  navigated. Playwright now runs two workers. Every failure was contention between tests, confirmed by
  each spec passing alone; a blanket `retries` would have hidden the same problem rather than bounding
  it.

**Revisit if** the Lighthouse mobile score drops below the 95 target on the home page. The model is
one component and one dynamic import behind a props boundary, so removing it is a two-line change.

---

## ADR-027 — The customer confirmation is a second logged channel, not a second recipient

**Status** Accepted · post-launch, at the client's request (17 Aug 2026). Resolves open question 13.

A visitor who submits an inquiry now receives an email confirming it arrived and promising contact
within `INQUIRY_RESPONSE_HOURS` (24). Until now the only message an inquiry produced went to the
company; the customer got a success page and then silence, and a success page is not something anyone
can forward, search for later, or show a colleague.

**It is a distinct `notification_log` channel — `customer_email` — rather than a second recipient on
the existing send.** The cheap implementation is one Resend call with the customer copied in. It was
rejected for two reasons, and the second is the load-bearing one:

- The messages are not the same message. One is a work order for a representative — full contact
  details, the shipping address, the customer's notes. The other is a receipt-shaped reassurance for
  the person who wrote them. Copying the customer on the internal notification would mail them their
  own address back inside a document written about them.
- **They fail independently, and `notification_log` is keyed `(order_id, channel)`.** One row cannot
  hold two verdicts. A single send to both means an operator reading the dead-letter list learns that
  _something_ did not deliver, not whether the company missed a lead or a customer is sitting
  unconfirmed. Those need different responses, so they need different rows.

The two intent rows are written together inside `create_inquiry`, for the same reason the first one
always was: a channel with no `pending` row is a channel that can be silently forgotten, and there
would then be nothing to say a customer was never confirmed.

Dispatch runs them **concurrently**. They share nothing, and serially they would add a second provider
round trip plus its retry budget to a request the customer is still waiting on. `Promise.all` is safe
here only because `runChannel` cannot reject — that guarantee is what stops one channel aborting the
other, and the tests assert it from both directions.

**Wording.** The client asked for "your order is placed". It says _inquiry received_ instead. This
application takes no payment and every other surface says so; an email announcing a placed order would
be the single place the site told a customer they had bought something, and it is the version they
would keep. The reference number is called a reference, the money is labelled estimated, and a test
fails the build if the words "your order", "purchase", "receipt", "invoice" or "paid" appear in either
body.

**Sender.** `CUSTOMER_CONFIRMATION_FROM`, falling back to `INQUIRY_NOTIFICATION_FROM` when unset. Two
variables because the readers differ: the internal notification can come from anything that delivers,
while the confirmation should come from an address a customer recognises and can reply to. The fallback
is what keeps the new variable optional — an environment that never sets it still sends confirmations
rather than silently skipping them.

**Known limitation, and it is question 12, not this ADR.** Resend's shared `onboarding@resend.dev`
sender only delivers to the Resend account owner. Until `peptologics.com` is verified with SPF and DKIM,
every confirmation to a real customer records `failed` — visibly, in the dead-letter list, which is the
correct behaviour but is not a working feature. The internal notification has always had this problem;
the difference is that a customer now notices.

**Revisit if** confirmations start being marked as spam, or the client wants the response window
changed — the latter is one constant.

---

## ADR-028 — Dwell time is an elapsed duration, and the client IP is the right-most forwarded entry

**Status** Accepted · Post-launch hardening. The single-proxy assumption behind the client-IP rule is amended by ADR-032: it is unverified behind Amplify.

**The dwell time.** ADR-021 measured the time on the form as `Date.now()` on the device minus a timestamp
the form stamped at mount, and compared it with the server's clock. A device whose clock runs ahead of
the server's by more than the visitor spent on the form produces a negative dwell. That reads as a bot,
so the inquiry was suppressed: the visitor was told it was received, nothing was stored, nothing was
emailed, and the cart was cleared. ADR-021 recorded this as an accepted false positive. On review it is a
silent loss of a real lead, and the fix costs nothing: the form now measures the elapsed time from mount to
send with `performance.now()`, sends it as `formElapsedMs`, and the server compares only that number. No
two clocks need to agree. Forgery is no easier than before, since the field was always client-supplied.

**The rate-limit key.** `getClientIp` took the left-most `x-forwarded-for` entry. Each proxy appends the
address it received, so the left-most entries are whatever the visitor sent, and a visitor could present a
fresh address on every request and so open a fresh bucket each time. The key is now the right-most entry,
the one our own edge appended. This assumes a single proxy, the previous host's edge, between the visitor and the function. _(Historical: **superseded by ADR-033**; behind Amplify's CloudFront the rule is amended, see the ADR-028 amendment.)_
A CDN placed in front would make every visitor share one bucket, and this rule would need revisiting then.

**The honeypot.** It was named `company-website`. Browsers autofill fields whose names read like address
fields, so a visitor whose profile carried an organisation could have the hidden field filled, and a real
inquiry would be dropped. It is now `leave-blank-field`, which no address heuristic matches.

Consequences accepted deliberately:

- The contract changed for any client that posted `formStartedAt`. Only our own form does, and it ships
  with the server. An old client that still sends the epoch field has no `formElapsedMs`, so it is treated
  as a failed dwell check, which is the same safe direction as before.
- The elapsed time is still forgeable. A bot that claims a long dwell passes, as ADR-021 already said.

**Amended 2026-11-24 — the client IP behind Amplify.** The diagnostic from ADR-032 was read on the live
site. Two requests to `POST /api/inquiries` from one machine, sending no `x-forwarded-for` of their own,
each logged `xffEntryCount: 2` and the headers `x-forwarded-for`, `cloudfront-viewer-address` and
`x-amzn-trace-id`. So `x-forwarded-for` arrives as `<visitor>, <CloudFront edge>`, and the right-most rule
above keyed on the edge address, not the visitor: every visitor served by one edge shared a bucket. The
rule is now:

1. Use `cloudfront-viewer-address` (`IP:port`, port after the last colon, IPv6 unbracketed) when its
   address part is a valid IPv4 or IPv6 address. CloudFront sets this header itself and overwrites a
   client-sent value, so it cannot be spoofed while the app is reachable only through CloudFront, as
   Amplify Hosting is.
2. Otherwise use the second-from-right `x-forwarded-for` entry when there are two or more, which is the
   address CloudFront recorded for the visitor. With a single entry, use it. Then `x-real-ip`, then
   `unknown`.

Both steps assume the app is reachable only through CloudFront and that exactly one proxy sits behind it.
A change to that path, or direct access to the compute layer, means the rule must be revisited. The
temporary `RATE_LIMIT_DIAGNOSTIC` variable and its logging were removed.

---

## ADR-029 — A failed catalog read throws, so the last good page is kept

**Status** Accepted · Post-launch hardening

The catalog, inquiry, cart and home pages are statically rendered and revalidated hourly. When the catalog
read failed, they returned a failure view. Under `revalidate`, a rendered response counts as success, so a
single transient database error replaced the last good page and was served for up to an hour. Next's
incremental-static-regeneration guide describes the reverse: when a revalidation throws, the previous page
stays in place and the next request retries.

Those pages now throw the service's failure. The route's error boundary shows the failure only when there is
no earlier page to keep, which is the first render after a deploy. A build that runs while the database is
unreachable fails instead of publishing a failure view. On the previous host (superseded by ADR-033; Amplify likewise keeps the last successful build live), the previous deployment stays live, so visitors
still get the last good site.

`app/global-error.tsx` now covers a failure in the root layout itself. It carries its own document and inline
styles, because it replaces the layout that would otherwise supply them.

---

## ADR-030 — Moving content has a visitor pause, and new motion stays below the fold

**Status** Accepted · Post-launch

WCAG 2.2.2 (level A) requires a way to pause, stop or hide moving content that starts by itself and runs for
more than five seconds. The announcement strip, the trust row and the hero's 3D model all moved with no
control. Reduced-motion visitors were already covered by the global rule; everyone else was not.

Each moving element now has a pause control, which is the visitor's own and lasts for that visit only: the
strip marks itself and CSS pauses the track; the trust row pauses its timeline, and a visitor's pause is kept
apart from the hover pause so leaving the row cannot restart it; the hero's model stops its render loop. The
controls are hidden under reduced motion, where those elements are already still.

The new motion is limited to what does not compete with reading or the call to action: scroll reveals below
the fold, the process connector drawn once as its section arrives, a one-time confirmation drawing on the
inquiry success page, and hover and focus states. No new motion autoplays above the fold. The strip and the
hero model did autoplay there before this decision, which is why they now have controls. The hero's text is
deliberately not animated, because the headline is the largest contentful paint. The scroll effects reuse the
existing reveal observer and CSS, so no dependency was added.

**Conflict to resolve.** `docs/brand-guidelines.md` §4 and §7 discourage decorative motion above the fold and
during reading. The motion added here is below the fold and visitor-controlled, which those sections permit in
spirit, but §7 still reads as a ban. The brand document should be amended by its owner, not left to contradict
the code.

---

## ADR-031 — Real-user speed goes to our own endpoint and the host's logs

**Status** Accepted · Post-launch

Lighthouse and the Playwright specs measure the site on a fast machine; neither says how fast it is for the
people who actually visit. The browser already measures that, so each visitor's LCP, INP, CLS, FCP and TTFB
are now sent to `POST /api/vitals` and written as structured `web_vital` log lines.

_(Host now settled: AWS Amplify, ADR-033.)_ Two hosted alternatives were rejected. The previous host's speed-insights product gives a dashboard but works only there, and
the host is not settled — the site is being trialled on AWS Amplify. CloudWatch RUM is the reverse: Amplify
only, and it needs AWS origins added to the CSP. Next's built-in `useReportWebVitals` plus a 50-line route
works on any host, adds no dependency and no third-party script, and leaves `connect-src 'self'` untouched.
The cost is that there is no ready-made dashboard: the numbers are read through the host's log search.

Reports carry the page path and nothing else about the visitor — no query string, user agent or IP. The
endpoint answers 204 to everything and is not rate limited, because a flood can only add log lines.

Revisit if traffic grows enough for log volume to matter (sample in the reporter), or once the host is
settled and its own monitoring product is worth the trade.

A slow-device spec (`e2e/slow-device.spec.ts`) was added at the same time: a phone profile with the CPU
slowed 4× and the network on "Slow 4G", checking LCP stays under 4 s and the add-to-list journey still works.

---

## ADR-032 — `APP_ENV` replaces the previous host's environment flag

**Status** Accepted · Migration hotfix

The site runs on AWS Amplify, not the previous host. That host's environment flag is set only there, so on Amplify it
was always undefined, and everything keyed on it silently took the "not production" branch:

1. `robots.txt` served `Disallow: /` on the live site, keeping it out of search engines.
2. The two launch-critical build checks from ADR-025 (real site URL, all email variables) never ran.

**Decision.** A variable we own, `APP_ENV` (`development` | `staging` | `production`, optional),
set per Amplify branch: `main` is `production`, `staging` is `staging`, and it is unset on a
developer's machine. Only `production` opens `robots.txt` and enables the ADR-025 checks. The fake
host those checks reject is now `*.amplifyapp.com`.

**Why not `NODE_ENV`.** A staging build also runs with `NODE_ENV=production`, so it cannot
separate staging from production. That reasoning from ADR-025 still holds.

**Amends** ADR-025 (keyed on the previous host's environment flag, rejected its default domain) and ADR-028 (the client-IP rule
assumed one proxy).

**Client IP, unverified.** Behind Amplify, requests pass through CloudFront and then its compute
layer, so the right-most `x-forwarded-for` entry may be a CloudFront address shared by every
visitor, putting everyone in one rate-limit bucket. This cannot be checked locally. The rule is
unchanged. Setting `RATE_LIMIT_DIAGNOSTIC=true` makes `POST /api/inquiries` log a
`client_ip_diagnostic` line holding only the entry count and the names of the forwarding headers
present, never an address. The log is temporary and is removed once read.

**Update 2026-11-24.** The diagnostic was read and removed; see the ADR-028 amendment.

**Cost** One more variable to set per Amplify branch. Forgetting it on `main` closes `robots.txt`
again, which is why the production checks fail the build rather than warn.
---

## Open questions — awaiting the client

Nothing here is invented in code without being listed as `PLACEHOLDER`.

### Blocks product content

| #   | Question                                                                                                                                             | Current default                                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Product descriptions for all 12 compounds.** Regulated-adjacent copy; will not be AI-generated.                                                    | `NULL` in the seed. Catalog ships with specs only.                                                                                                               |
| 2   | Trust-badge captions. The client's poster renders them as garbled text (`PREGISION YOU CAN FAUST`, `CINOE CADE STRANGES`), so the intent is unknown. | Clean process-only copy written: third-party tested, COA on request, cold-chain handling, sealed and tracked, research use only. **Each must be substantiable.** |
| 3   | Are the 12 prices correct? BPC-157's cost-per-mg is missing its `$` on the poster, which suggests it is not authoritative.                           | Seeded as read.                                                                                                                                                  |
| 4   | Product categories.                                                                                                                                  | `('peptide','blend','cosmetic','supply')` — invented. GHK-Cu is arguably cosmetic.                                                                               |
| 5   | ~~K-L-O-W composition — which peptides at what ratios in the 80 mg blend?~~                                                                          | **Moot.** K-L-O-W was withdrawn on 27 Aug 2026 and the row is archived. Revive the question with the product if it returns.                                      |
| 6   | Which products are featured on the home page, in what order?                                                                                         | `featured = false`, `sort_order = 0` for all.                                                                                                                    |
| 7   | Product photography.                                                                                                                                 | None. Catalog is image-free by design — stock vial photography is a compliance risk.                                                                             |
| 8   | COA availability — per product or per lot? Hosted where?                                                                                             | `coa_url` column exists, unpopulated.                                                                                                                            |

### Blocks the gate

| #   | Question                                                                                                          | Current default                                               |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 9   | **The exact Research-Use-Only legal text.**                                                                       | Professional claim-free draft, marked `TODO: counsel review`. |
| 10  | Re-prompt interval.                                                                                               | 30 days.                                                      |
| 11  | Must acknowledgement be provable per order? If so, the affirmation-text version and IP hash may need storing too. | `orders.ruo_acknowledged_at` only.                            |

### Blocks operations

| #   | Question                                                                                                                                                                                                                               | Current default                                                                                                                                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12  | Which inbox receives inquiries? Which domain sends?                                                                                                                                                                                    | Set, but sending from Resend's sandbox `onboarding@resend.dev`, which delivers **only to the Resend account owner**. `peptologics.com` must be verified in Resend before launch.                                        |
| 12b | _(Superseded by ADR-033 and ADR-035: the DynamoDB move gives dev, staging and prod their own tables.)_ One Supabase project serves development, preview and production. Create a second for non-production, or use Supabase branching? | Shared. Acceptable while there are no real leads; a preview deploy currently writes orders to the database production reads. Points 1 and 2 in `docs/deployment.md` cover both fixes; neither changes application code. |
| 13  | ~~Does the customer get a confirmation email?~~                                                                                                                                                                                        | **Resolved 17 Aug 2026.** Yes — sent on submit, promising contact within `INQUIRY_RESPONSE_HOURS` (24). See ADR-027. Depends on question 12: it cannot reach real customers from Resend's sandbox sender.               |
| 14  | PII retention period and deletion-request process.                                                                                                                                                                                     | No retention job. Rows kept indefinitely.                                                                                                                                                                               |
| 15  | How does the company read inquiries and move `status`?                                                                                                                                                                                 | **Supabase Studio. No admin UI is in scope.**                                                                                                                                                                           |
| 16  | Analytics — the previous host's (no longer applicable, ADR-033), GA4, Plausible, none?                                                                                                                                                 | None installed. Affects the CSP header and the privacy policy.                                                                                                                                                          |
| 17  | Shipping geography — US only?                                                                                                                                                                                                          | `country` defaults `'US'`; `state` free text; phone validation permissive so international numbers are not rejected.                                                                                                    |
| 18  | Returns policy and shipping times for the FAQ and Terms.                                                                                                                                                                               | Placeholder text, marked.                                                                                                                                                                                               |
| 19  | Order number format.                                                                                                                                                                                                                   | `PL-001000` — invented.                                                                                                                                                                                                 |

### Commercial, not engineering

Some compounds in the catalog are restricted by most payment processors and by Google and Meta ad
policies. This does not affect the build — there are no payments, which is precisely why the
lead-generation model works — but it will constrain any future payment integration and any paid
acquisition plan.

---

## ADR-033 — The host is AWS Amplify in `us-east-1`

> **Update (2026-12-01, Stage 2):** done. `peptologics.com` is served by branch `main` of the `us-east-1` app
> `d10n0qgtlyryh5`, next to `staging`. The `eu-north-1` app `d1zqn3kd1eopzq` named in the context below has no
> domain and is kept only as a rollback until it is deleted. See [deployment.md](./deployment.md#hosting).

**Status** Accepted · AWS migration. **Supersedes** the previous-host-specific parts of ADR-008 (cache measurement), ADR-025 (host checks), ADR-028 (single-proxy assumption), ADR-029 (previous-deployment wording) and ADR-031 (host "not settled").

**Context.** The site runs on **AWS Amplify Hosting** (`WEB_COMPUTE`, Next.js SSR), app `peptologics`, id `d1zqn3kd1eopzq`, region `eu-north-1`, building `main`. The previous host is no longer used, yet the code and documentation described its setup. The AWS account is shared with other projects, so only peptologics resources are in scope. The owner chose one account with strict IAM (D1).

**Decision.**

1. Amplify is the only host. Every statement about the previous host in the docs is history or removed.
2. The app moves to **`us-east-1`** (**planned**). Amazon SES and DynamoDB (ADR-035, ADR-037) are to live in the same region.
3. **Two** branch sites: `staging` (live in `us-east-1`) and `main` (**planned** in `us-east-1`). There is **no `dev` branch and no dev site** (D12); developers test on their own machines against the dev table.
4. Environment flag: `APP_ENV` (ADR-032). Previews are replaced by Amplify branch deploys.
5. Environment variables live in Amplify and are written into `.env.production` at build time. Today, secrets stay there. Planned: DynamoDB and SES are reached through the app's IAM role with no access keys; whether other secrets move to SSM is undecided.
6. Rollback is a redeploy of the last good build in Amplify, or a revert PR for code (see `docs/deployment.md`).

**Consequences.**

- Amplify rejects variable names starting with `AWS_`, and its build spec passes only variables with approved prefixes to the server runtime. A new variable with another prefix silently never reaches the live site; the control chat must add the prefix.
- The region move means a new app, new branch settings, a new domain association and recreating the Amplify redirect rules, including `www` → apex (301), which exists because the origin check once refused every `www` request.
- The domain's DNS is in Route 53 and mailboxes are on Namecheap Private Email, so the move must not touch `MX` or the root SPF record.
- Hosting-specific measurements recorded earlier (its cache header) are history and are not re-measured here.

---

## ADR-034 — Changes reach production through `staging`

> **Update (2026-12-01):** the pull requests, the `ci` check and the PR rulesets are replaced by direct pushes (ADR-041). The `staging` → `main` order stays.

**Status** Accepted · AWS migration, implemented by the Git workstream (PRs #52 and #53).

**Context.** There was one long-lived branch in practice, `main`, and a stale `dev`. With the previous host's previews gone and no dev site (D12), changes need a place to be checked on a real deployment before production.

**Decision.**

- Two long-lived branches: `main` (production) and `staging`. **`staging` is the default branch.** `dev` is retired (tag `archive/dev`); `fix/security-patches` is archived as tag `archive/fix-security-patches`.
- **Feature flow:** `feature/*` or `fix/*` from `staging`, tested locally against the dev table, PR into `staging`, `ci` green, **squash** merge.
- **Promotion:** PR `staging` → `main`, `ci` green, **merge commit**, never squash, so the branches share history.
- **Hotfix:** `hotfix/*` from `main`, PR into `main`, squash, then back-merge `main` into `staging` with a merge-commit PR.
- **Protection:** rulesets `main-protection` and `staging-protection` forbid deletion and force-push and require a PR and the `ci` check. **0 approvals** are required, because the owner is the only approver and GitHub does not let an author approve their own PR (D8). `main-protection` is not required to be up to date, so a promotion never needs a back-merge first; `staging-protection` is.
- **CI** (`.github/workflows/ci.yml`) runs on PRs into both branches: `npm ci`, `npx next typegen`, typecheck, lint, format check, tests. A guard fails any PR into `main` whose source is not `staging` or `hotfix/*`. Actions are pinned to commit SHAs.

**Consequences.**

- No build step in CI yet, because the build reads the live database. One is to be added after the DynamoDB workstream (ADR-035, planned).
- The Amplify `staging` site is planned (ADR-033); until it exists, staging is a branch only.
- Squash on feature PRs keeps `staging` linear; merge commits on promotion keep `main` and `staging` in step. Using the wrong method is the usual cause of a promotion that then conflicts.

---

## ADR-035 — DynamoDB replaces Supabase, with a single-table design

**Status** Done 2026-12-02 (Stage 4). Accepted (D3, 2026-11-23) · AWS migration, DynamoDB workstream (Chat 07). Live moved to DynamoDB `peptologics-prod` on 2026-12-02; the Supabase code, `supabase/`, `coaReports.ts` data, one-time scripts and packages were removed the same day (Chat 17, D45). The text below is the original decision and is kept as written, including the switch and fallback it describes.

**Context.** The site moves to AWS (ADR-033). The data is small (about 20 products, tens of inquiries) and every access pattern is known: the catalog, a product by slug, create an order, update a notification, count a rate-limit hit. One AWS account, three environments (D1, D2, D12).

**Decision.**

- **One table per environment**, on-demand: `peptologics-dev` (developer machines only; no dev site), `peptologics-staging` (seeded from prod data, D2) and `peptologics-prod`. Identical key schema and three indexes (`GSI1`, `GSI2`, `GSI3`); TTL on `expires_at`. The layout is in `docs/database.md`.
- **A switch, not a replacement.** `INQUIRY_DATA_STORE` is `supabase` or `dynamodb`; unset means `supabase`, so merging changes nothing. `container.ts` builds all four repositories from the chosen store behind unchanged interfaces, so services and their tests do not move. The `SUPABASE_*` variables are required only while the store is `supabase`; `DYNAMODB_TABLE_NAME` only when it is `dynamodb`. Rolling back is setting the variable back and rebuilding.
- **The atomic write is one `TransactWriteItems`**: idempotency guard, order, lines and both `pending` notifications (at most 29 items). The order number comes from a counter advanced just before, with `SET seq = if_not_exists(seq, 999) + 1`, so a fresh table starts at `PL-001000`. A gap after a failed transaction is accepted, as it was with the Postgres sequence (ADR-004).
- **Idempotency** is a guard item with `attribute_not_exists`. A concurrent duplicate is cancelled on that item and answered with the winner's order and `created: false`, so it notifies nobody a second time.
- **The dead-letter list is a sparse index**: only `pending` and `failed` notifications carry `GSI3` keys; recording `sent` or `skipped` removes them.
- **Rate limiting** is one atomic `ADD` per bucket per window, the window in the key. Correctness does not depend on TTL, which DynamoDB applies lazily.
- **What Postgres enforced with CHECK constraints is enforced in code** (`order.invariants.ts`), each rule unit-tested, and listed in `docs/database.md`. Foreign keys are not enforced; order lines keep their snapshot and products are archived, never deleted.
- **Credentials come from the IAM role** (Amplify) or `AWS_PROFILE` (local), never env variables; the region is the constant in `src/lib/aws/config.ts`. The app's role gets `GetItem`, `PutItem`, `UpdateItem`, `Query`, `TransactWriteItems`, `ConditionCheckItem` and `DescribeTable` on one table and its indexes.
- **Data moves with `scripts/migrate-supabase-to-dynamodb.ts`**: dry run by default, idempotent, original ids kept, soft-deleted rows included (D9), `--products-only` for the dev table, `--since` for the delta pass and `--counter-floor` for the cutover (D6).

**Consequences.**

- **Reads of a global index are eventually consistent.** Harmless for the catalog; the order path uses primary-key reads only.
- **No joins and no ad-hoc SQL.** Staff look at inquiries through email and the DynamoDB console until the admin page (D4) exists. The `ORDERS#<yyyy-mm>` index on `GSI1` is there for it.
- **Referential integrity is a convention**, not a constraint. The write path is the only writer, and it is tested.
- **The build can stop depending on a live database** once the catalog read uses the DynamoDB store, which is what allows a `npm run build` step in CI later (see ADR-034).

---

## ADR-036 — Catalog filtering and sorting move into the repository

**Status** Accepted (D5, 2026-11-23) · DynamoDB workstream (Chat 07).

**Context.** The Postgres repository filtered by category, searched names with `ilike` and sorted with `ORDER BY`, because CLAUDE.md says to sort and filter in the database. DynamoDB cannot do a substring search or sort by an arbitrary attribute without an index per sort.

**Decision.** `findActive` reads the whole catalog with one Query on `GSI1` (`PRODUCTS`) and `product.query.ts` filters, searches and sorts it, on the server, then applies the limit. `findFeatured`, `findByIds` and `listActiveSlugs` use the same read. `findBySlug` uses `GSI2`. The visibility rule (`status = 'active'` and not deleted) is applied to every read, in one function.

**Consequences.**

- Still server-side, still one request; nothing is filtered in the browser.
- It costs a read of the whole catalog per call, which is fine at about 20 products (a few kilobytes). **Revisit when the catalog passes roughly 200 products or the Query result nears 1 MB** (it paginates correctly before then, but the cost and latency stop being negligible). The answer then is an index per sort, or a search service.
- Sorting uses `localeCompare` with the `en` locale, which can differ from the Postgres collation for unusual characters.

---

## ADR-037 — Amazon SES replaces Resend, behind a provider switch

**Status** Done 2026-12-01 · AWS migration, SES workstream (Chat 06). SES has been the live provider since 2026-12-01. Resend was removed in Stage 4 (Chat 16): `src/lib/resend/`, `RESEND_API_KEY` and the `resend` choice are gone, and `INQUIRY_EMAIL_PROVIDER` accepts only `ses` (unset means `ses`). The text below is the original decision.

**Context.** The migration moves email to Amazon SES in `us-east-1` (domain `peptologics.com` verified, configuration set `peptologics-prod`). Email is the only notification channel (ADR-023) and the customer confirmation is its own logged channel (ADR-027), so a cutover that drops mail is a lost lead.

**Decision.**

- **A provider switch, not a replacement.** `INQUIRY_EMAIL_PROVIDER` is `resend` or `ses`; unset means `resend`, so merging this changes nothing. Switching, or rolling back, is changing the variable plus one Amplify rebuild (about 2 minutes). `src/lib/email/` holds the dispatcher; `src/lib/ses/` and `src/lib/resend/` are transports only.
- **No fallback between providers inside a send.** Two providers per message makes failures hard to trace.
- **Credentials come from the IAM role**, never from code or env: the Amplify compute role in production, `AWS_PROFILE` locally. The role is limited to `ses:SendEmail` and `ses:SendRawEmail` on the domain identity and the configuration set.
- **Region is a constant** (`us-east-1`, `src/lib/aws/config.ts`), not an env var: Amplify rejects names starting with `AWS_`, and there is only one region to get wrong.
- **`maxAttempts: 1` on the SDK client.** `withRetry` already retries (`NOTIFICATION_RETRY_ATTEMPTS`); stacking the SDK's retries beneath ours would multiply attempts and blur which layer gave up.
- **Every send passes `INQUIRY_SES_CONFIGURATION_SET`**, which publishes bounce, complaint and delivery events. It is required in production when the provider is `ses`.
- **Error classes.** Throttling, 5xx and network errors are retryable. `MessageRejected`, `MailFromDomainNotVerifiedException`, account/sending-paused and permission errors fail fast.
- **Header-injection guard.** CR/LF in subject, from, to or reply-to is rejected (not stripped), even though SES builds the MIME.
- **Message ID.** The SES MessageId is stored in the existing `notification_log.provider_message_id`; no schema change, so delivery and bounce events can be matched to an inquiry.

**Consequences.**

- **Retrying after a timeout or network error can send a duplicate email**, because SES may have accepted the first attempt. This is deliberate: a duplicate is preferable to a lost email.
- Until SES production access is granted, SES delivers only to the verified domain, so customer confirmations cannot be live-tested before then.
- Until the later cleanup PR, both transports and `RESEND_API_KEY` stay in the code base.

---

## ADR-038 — The admin lives at `/admin`, behind Cognito, with Owner and Editor roles

**Status** Accepted (D35, D36, 2026-11-27) · Admin workstream, Phase 1 (Chat 11). On staging and developer machines now. **Production gate removed (Stage 4, Chat 16):** live turns the admin on once the three Cognito settings and the DynamoDB store are set on `main`; until then it returns 404.

**Context.** Staff need to manage products, orders, lab reports and page content without a developer (this replaces D4). Until now the site was fully public and static. The admin is its first authenticated surface, so it sets the security model for every later phase.

**Decision.**

- **Login is Amazon Cognito managed login**: authorization-code flow with PKCE, email, password and a TOTP code. There is no sign-up path; an administrator creates users. MFA, password rules and lockout are Cognito's.
- **Sessions are httpOnly, Secure, `SameSite=Strict` cookies** set by the `@aws-amplify/adapter-nextjs` route handlers at `/api/auth/*`. No token reaches JavaScript or localStorage. The callbacks are `/api/auth/sign-in-callback` and `/api/auth/sign-out-callback`.
- **Strict works for the tokens; the state cookies are Lax.** The library sets the short-lived state and PKCE cookies `SameSite=Lax`, because a browser does not send a Strict cookie when Cognito redirects back to us, and it sets the token cookies on a 200 page that redirects client-side, so they are present on the next same-site request. A test pins both (`signInCookies.test.ts`), so a library change fails the build. `Lax` was the fallback and was not needed.
- **Every request is verified on the server** with `aws-jwt-verify` (`iss`, `client_id`/`aud`, `token_use`, `exp`, and that the access and ID tokens belong to the same user). `requireAdmin({ role })` is the one check, used by every admin page, action and route. `proxy.ts` only redirects signed-out visitors, refreshes cookies and sets the CSP; it is not the boundary.
- **Roles are Cognito groups**, from the `cognito:groups` claim: `owner` (everything) and `editor` (products, content, orders; no settings or staff). A signed-in user in neither group sees "No access". The UI hides what a role cannot use; the server refuses it.
- **Boundary.** `/admin/**` is dynamic, `no-store`, `noindex, nofollow`, disallowed in `robots.txt` and absent from the sitemap. It has its own root layout, so none of the public chrome or the disclaimer gate loads, and a per-request nonce CSP, which the public site's static pages cannot use (see the note in `next.config.ts`).
- **Two root layouts.** To give the admin its own `<html>`, the public routes moved into the `(site)` route group. URLs are unchanged. Two side effects were handled: `global-not-found.tsx` renders the public 404 for unmatched URLs, and Next adds a folder hash to metadata images inside a group, so the share images are now `opengraph-image-<hash>`; `next.config.ts` rewrites the old addresses to them.
- **Audit log.** One DynamoDB item per admin action (`AUDIT#yyyy-mm`), holding staff email, role, action, target, time and request id. Phase 1 logs sign-in, sign-out and access denied; later phases log every change.
- **On or off without a new variable.** Amplify passes only a fixed list of variable prefixes to the server, so there is no `ADMIN_ENABLED`. The admin is on only when the three Cognito settings are present, the store is DynamoDB and `APP_ENV` is not `production`. The last condition is removed by the Stage 4 PR.
- **No new environment prefix.** The adapter wants `AMPLIFY_APP_ORIGIN`; the app sets it from `NEXT_PUBLIC_SITE_URL` in code.
- **Amendment, Phase 3 (Orders, D41, 2026-11-28).** The audit log now also records `order_viewed` (an order's page shows personal data), `order_status_changed`, `order_note_added`, `order_hidden` and `order_restored`. An audit item holds the order number and the changed fields only: **no customer data and no note text.** Orders get `version` (optimistic lock) and `GSI2PK = ORDERNO#<number>` (open an order by its number), staff notes are append-only `NOTE#` items under the order, and "Mark as test / spam" is a soft delete (`deleted_at`). The admin's order reads use only Query, on `GSI1` by month, `GSI2` by number and `GSI3` for the email badge. Phase 3 repeats the Phase 2 transaction-commit pattern; the third use (Phase 4) extracts a shared admin helper.

**Consequences.**

- Three new server-side dependencies (`aws-amplify`, `@aws-amplify/adapter-nextjs`, `aws-jwt-verify`), pinned exactly. None reaches a client bundle (checked in the build output).
- Staff are managed by hand in Cognito until a later phase adds a screen.
- Sign-out is a GET link, so another site can sign someone out. Disabling a user in Cognito ends their session at the next token refresh (within 30 minutes), not instantly.
- The share-image URLs gain a hash, and the rewrites depend on the folder names `(site)` and `products/[slug]`.

---

## ADR-039 — Admin products: archive not delete, retired slugs, and a product page rendered on every request

**Status** Accepted (D35, D37, 2026-11-28), amended 2026-11-28 (Chat 12 follow-up 1: the page is dynamic, the build webhook is gone; supersedes ADR-014's `dynamicParams = false` for the product page) · Admin workstream, Phase 2 (Chat 12). On staging and developer machines now; **live only after Stage 4**.

**Decision.**

- **No hard delete (D37).** "Delete" archives a product (`status = archived`). Restorable, and the slug stays reserved.
- **One transaction per change.** The product, its slug guards and its audit item are written together, so a change cannot exist without its log line. Writes are guarded by a `version` attribute (optimistic lock); an item copied from Supabase has none and counts as 0.
- **Retired slugs are data (D26).** A rename keeps the old slug's guard as `slug_redirect`, naming the product. A request for a retired slug is answered with a permanent redirect (308) to the product's current page. The old PL3, PL2 and Elora redirects stay in `next.config.ts` until after Stage 4.
- **`/products/[slug]` is rendered on every request (`dynamic = "force-dynamic"`).** First attempt (the original ADR text): keep `dynamicParams = false` and call an Amplify build webhook when a product is created. Two attempts to render unknown slugs on demand had failed on a production build (`connection()` before `notFound()`, with and without `revalidate`: every unknown slug was a 500, `DYNAMIC_SERVER_USAGE`, because the first request for a slug that was not prebuilt is still a prerender in Next 16.4.6). Staging then showed the webhook design was not enough: **on Amplify the page's HTML is held by CloudFront for the `s-maxage` Next sends (3600 s), and `revalidatePath` does not reach it** (Amplify manages the distribution; its docs say on-demand ISR is not supported). Measured: an archived product's page was a 404 at the origin (a request with a cache-busting query string) while the plain URL kept answering 200 with the old price from `x-cache: Hit from cloudfront` for up to an hour. A dynamic page is sent `private, no-cache, no-store`, so nothing keeps a stale copy. It gives an edit on the next request, a real 404 for an unknown or archived product, a 308 for a retired slug, and a page for a new product on its first request, so **no rebuild webhook, no "Publish now", no build state in DynamoDB**.
- **The product share image is dynamic too** (`opengraph-image`): a new product has a card at once, an unknown or archived product is a real 404.
- **The other catalog pages stay static but with a one-minute window** (`/`, `/products`, `/lab-testing`, the sitemap: `revalidate = 60`, was 3600). CloudFront holds them for that long and nothing purges them, so an admin edit takes up to a minute to show there. The save still calls `revalidatePath` for them, which refreshes the origin.
- **Images.** Browser PUT to S3 with a presigned URL signed for the exact type and size; the server checks the object by content and re-encodes it as a WebP (at most 1200 px) before it reaches `products/`, the only prefix CloudFront serves. The bucket name and CloudFront address are `NEXT_PUBLIC_` variables (neither is secret).

**Consequences.**

- Three new dependencies: `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` and `sharp` (already installed by Next, now a direct dependency).
- The product page costs a few DynamoDB (or Supabase) reads and one render per view, and its first byte is slower than a CDN-served page. Traffic is small. After promotion to `main`, production product pages are dynamic too.
- `/`, `/products`, `/lab-testing` and the sitemap can show an old price for up to a minute after an edit.
- `POST /api/revalidate` still clears the origin cache for those pages; it does not reach CloudFront either.
- The public and admin CSP gain the media bucket's origin in `connect-src` when a bucket is configured.
- Out of stock still hides a product from the shop (no "sold out" label).
- A `next.config.ts` redirect outranks a product page, and the admin cannot see those sources. The form warns staff; moving them into data is a follow-up after Stage 4.

---

## ADR-040 — Admin lab reports: COAs in DynamoDB behind a switch, files under `coa/*`, one commit helper

**Status** Accepted (D42, 2026-11-29)

**Decision.**

- **Owner only.** Lab reports are an Owner-only area; an Editor never sees them and is refused on every page and action.
- **The source follows `INQUIRY_DATA_STORE`.** DynamoDB mode reads lab-report items; Supabase mode keeps reading `coaReports.ts`, which is also the seed and is deleted at Stage 4. No Supabase table is added. The page asks a `CoaRepository` (two implementations) and gets the same `CoaEntry` shape either way, so `CoaLibrary` renders identically.
- **A report is an item in its product's partition** (`PK=PRODUCT#<id>`, `SK=COA#<uuid>`) with `GSI1PK=COAS` on the existing index, so every report is one Query and no index is added. Joined to the catalog by product id, a slug rename cannot orphan a report.
- **Archive, not delete**, and one "Previous certificate" at a time, set only where `getPreviousReport()` would show it. The pure mapper that builds a `CoaEntry` from reports is shared by the public read and the admin, so they cannot disagree.
- **Files** use the product-image flow under `coa/*`: PDFs are checked by their `%PDF-` bytes and stored unchanged; images are re-encoded to WebP. Existing files stay in `public/coa/`.
- **One transaction helper.** `adminCommit.ts` holds the transaction build, the size guard and the failed-condition mapping for products, orders and lab reports. Moving the first two onto it changed no behaviour: their tests pass unchanged.

**Consequences.**

- Until Stage 4 the admin edits staging and dev only; production's `/lab-testing` still reads `coaReports.ts`.
- The seed script must run on each table (the control chat runs it) before `/lab-testing` shows anything there.
- The compute role and both media bucket policies need `coa/*`.
- "One report per product per lab code" is checked by a read before the write, not by a guard item: a rare double submit by two Owners at once could add the same code twice. Acceptable for one Owner at low volume; a guard item is the fix if that changes.

## ADR-041 — Direct pushes replace pull requests and GitHub Actions CI

**Status** Accepted · 2026-12-01 (owner, D43). **Amends** ADR-034.

**Context.** Since 2026-11-24 every change reached `staging` and `main` through a pull request, with the GitHub
Actions check `ci` (typecheck, lint, format, tests) required by two rulesets and 0 approvals (D8). The owner is
the only developer and approver and chose to drop the PR step. Every push to `staging` or `main` starts an
Amplify build, so the owner also wants fewer, larger pushes.

**Decision.**

- Changes reach `staging` and `main` by direct push. No pull requests.
- The `ci` workflow is switched off (kept in the repo; `gh workflow enable ci` turns it back on). Rulesets
  `main-protection` and `staging-protection` are disabled (kept). A new ruleset `no-force-push-no-delete`
  blocks force-pushes and deletion on both branches.
- Push to `staging` only once a whole work item is done, never per small commit. Docs-only changes wait for
  the next work item or use `[skip-cd]`.
- Before every push to `staging` or `main`, ask the owner. After the owner confirms, run `npm run verify`
  (typecheck, lint, format, tests, build) and push only if it passes. Worker chats follow the same rule.
- Promotion: `git merge --no-ff staging` on `main`, one push. Hotfix: push to `main`, then merge `main` into
  `staging`.

**Consequences.** Fewer Amplify builds and no PR overhead. In exchange, nothing on GitHub enforces the tests or
the `staging` → `main` order: they rely on `npm run verify` and the owner's confirmation. Amplify's build still
fails on type errors, leaving the previous version live. History has no per-change PR record; commit
messages carry it. GitHub Actions cost was $0 (public repository), so there is no saving there.

---

## ADR-042 — Site content: fixed sections in DynamoDB, plain text, restore previous

**Status** Accepted (D36, D46, 2026-12-02) · Admin workstream, Phase 5 (Chat 18)

**Context.** Staff need to change the site's words (and one picture) without a developer or a code push, but the
site is a lead-generation site with fixed layouts, legal pages and compliance wording, so a page builder (D36) or
free HTML would add risk for no gain.

**Decision.**

- **Fixed sections, one registry.** `src/features/content/constants/registry.ts` lists every editable section: its
  Zod schema, the text that ships in the code, the role that may edit it and the pages to refresh. Nothing else is
  editable. The admin form, the server action and the public page all read it.
- **One item per section** (`CONTENT#<page>` / `SECTION#<section>`) holding the text, a `version` and the last five
  earlier versions. A save or restore is one `TransactWriteItems` with its audit item, guarded by the version the
  form was opened with. A save whose item would pass 300 KB is refused.
- **Plain text only.** Trimmed, cleaned, length- and list-limited, `<` and `>` refused, rendered as text. Legal pages
  are heading, paragraph and list blocks; five exact phrases link to the pages they name. No Markdown, no HTML.
- **Defaults live in code.** A section with no item, an unreadable item or an unreadable table renders the shipped
  text and logs a warning. A page can never go blank and a build never fails because of content.
- **Live at once, restore in a click.** No drafts or preview (D46). Restore previous makes the version before the
  current one live as a new version and keeps the text it replaces. The first save keeps the shipped text as
  version 0.
- **Owner only for legal text and compliance notices; Owner and Editor for the rest.** Checked on every page and
  action by the section's own role. The compliance notices are one source for the footer, the product and inquiry
  pages, both share images, the page tag, the organization data and both confirmation emails.
- **Rendering.** The `(site)` layout sets `revalidate = 60`, because the footer, shipping line and notices are on
  every page. About, contact and the legal pages stop being fully static. A save also refreshes the origin's copy of
  the affected pages; the edge may hold one for up to a minute (D39).
- **Picture.** The home standards picture uses the product-image upload flow with its own rules (portrait allowed,
  at most 1600 px) and is stored as `products/content-<uuid>.webp`, so no AWS change is needed.
- **Audit.** `content_saved`, `content_restored`, `content_image_uploaded`; version numbers only, never text.
- **Also (D46).** `isLinkOnlySlug` covers `elora-*` as it does `pl3-*` and `pl2-*`.

**Consequences.**

- Pages that were static read one or two small Queries per regeneration (per minute at most), cents a month.
- A typo is live within a minute; Restore previous, the audit log and Owner-only legal text are the answer.
- Text built from code constants (the site name, the minimum age) is stored as plain text once edited and no
  longer follows those constants.
- Google text (titles, descriptions, share-card text) stays in code; the disclaimer gate and no-JavaScript notice
  keep their own wording.
- Staff text is free; there is no word blocklist (D25), so the naming rule is by hand.

## ADR-043 — Staff management through the admin, Cognito from the server, Owner only

**Status** Accepted (D47, 2026-12-02) · Admin workstream, Phase 6 (Chat 19)

**Context.** Until now only the control chat could invite, re-role or remove staff, in the Cognito console. The
Owner asked for a Staff screen, an activity log screen, a home summary and a clear "Only the Owner" message (D47).

**Decision.**

- **Cognito stays the directory.** No staff table in DynamoDB; the list is read from the pool (email, role, status,
  created date only). One small client (`src/lib/admin/cognitoStaff.server.ts`) behind a `StaffDirectory` port,
  one `StaffService` for the rules. Calls use the server's IAM role, limited to one pool per environment
  (`docs/deployment.md`); the pool ID is the existing public variable.
- **The site never handles a credential.** Cognito creates the user and emails its own temporary password
  (3 days); "Send invitation again" is `AdminCreateUser` with `MessageAction=RESEND`.
- **Owner only, hidden from Editors.** Nav, home card, pages and every action check Owner on the server; an
  Editor sees "Only the Owner can open this page" (`/admin/owner-only`).
- **Guards.** Not on yourself; never the last enabled Owner (a person in both groups is an Owner); email validated
  and lower-cased; confirm step for role change and turn-off.
- **Sign-out on change.** Role change and turn-off call `AdminUserGlobalSignOut`; the access token already issued
  lasts up to 30 minutes, so the screen says "within 30 minutes".
- **No delete** in the admin: turning someone off is reversible.
- **Audit.** `staff_*` actions; target `<email> (<sub>)` so the line stays readable (staff email is already the one
  personal datum in the log); role changes record `{from, to}`. The audit write follows the Cognito call and is
  not transactional with it (Cognito has no transaction); a failed audit write is logged, the action stands.
- **Activity screen** reads `AUDIT#<month>` only (Query, newest first, filters inside the partition, cursor paging).
  The home summary reads existing keys and indexes; no new index.

**Consequences.**

- Two Owners acting in the same second could both pass the last-Owner check (no atomic guard in Cognito); the
  list is re-read before each write and there are few Owners.
- Invitation email is from Cognito's default sender (50 a day, may land in spam); changing that means setting the
  pool to send through SES, a separate AWS change.
- A role change or turn-off is effective within 30 minutes, not instantly.
- Settings (build settings) and Google text are not part of this phase.

---

## ADR-044 — Discounts in DynamoDB, judged by the server, Owner only (D48)

**Context.** Seven discount codes were written in `src/features/cart/utils/coupon.ts`, which ships to every
browser: anyone could read every code, and a change needed a developer and a push. The owner asked for
Shopify-style discounts managed in the admin (D48, Chat 20).

**Decision.**

- **Storage.** One `DISCOUNT#<id>` / `META` item per discount (`GSI1PK=DISCOUNTS`, sparse, so the admin and the
  public pages read them in one Query), a `DISCOUNTCODE#<CODE>` / `GUARD` item per code (written in the same
  transaction as the discount, so two discounts can never share a code), and a `DISCOUNT#<id>` / `USE#<hash>` item
  per customer for once-per-customer limits. No new index. Status (Active, Scheduled, Expired, Used up, Turned off)
  is computed from the dates, the limit and the Turn off flag when read, so nothing has to run when a date passes.
- **Methods and types.** Code or automatic; amount off the order or off chosen products (all strengths of a product
  by name, or one strength); percentage or fixed amount. Minimum spend or item count; total-use limit; one use per
  customer; start and optional end. No buy X get Y, no free shipping, no customer segments. Turn off, never delete.
- **One discount per inquiry.** The most valuable applicable one wins: every active automatic discount, plus the
  typed code. A tie goes to the code. The visitor is told when a valid code lost to a better automatic discount.
- **Rules in one pure module** (`src/features/discounts/utils/evaluate.ts`): the browser preview, the code check
  and the submit run the same code. Percent off the order is `round(subtotal x percent / 100)` (the old rule, so the
  seven codes give the same amounts); products percent rounds per line; a fixed amount off products is per vial,
  capped at the line; an order-wide amount is split over the lines in proportion to their subtotals, rounded down,
  with leftover cents to the largest remainders (ties to the earlier line), so the line amounts add up to the
  order's `discount_cents` exactly. `order.invariants.ts` refuses a write where they do not.
- **Codes are private.** They leave the bundle. The cart asks `POST /api/discounts/check` (same-origin, 20 tries per
  15 minutes per hashed IP in its own bucket). An unknown, expired, turned-off, scheduled or used-up code all answer
  "That code is not valid."; only a missing minimum is explained. Automatic discounts are public by nature and reach
  the cart and the product cards as rules, never as codes.
- **Limits inside the order's transaction.** The discount's counter update (conditions: not turned off, within its
  dates, still the same code, `use_count < max_uses`) and, for once-per-customer, a `Put` of the use item with
  `attribute_not_exists`, are items of the order's own `TransactWriteItems` (at most 29 + 2 of 100). Two inquiries at
  once cannot both pass a limit of 1. If a discount step cancels the transaction, the repository retries once
  without the discount, under the same order id and number (nothing was written, so the number is unused and there
  is no gap), and the visitor is told plainly.
- **Customer = normalised email**: lower-case, trimmed, any `+tag` removed from the local part, then an HMAC-SHA256
  keyed with `RATE_LIMIT_SALT`. No plain email is stored with a discount. Rotating `RATE_LIMIT_SALT` resets every
  once-per-customer limit. A second address is a second customer: a soft limit, because staff price every inquiry
  by hand.
- **Order snapshot.** `discount_id`, `discount_label`, `discount_method`, `discount_kind`, `discount_value_type`,
  `discount_value` on the order and `discount_cents` on each line. `coupon_code` and `discount_cents` keep their
  meaning, so older orders read as before. Both emails and the admin order page show the discount.
- **Top strip.** A discount may carry an announcement. While it is active it replaces the shipping line; when it
  ends, is turned off or used up the next render (`revalidate = 60`) shows the shipping line again, with no staff
  action. Several: the most recently started wins, then the lower id. The compliance notices are never replaced.
  CloudFront can hold a page up to a minute more (D39).
- **Badges.** "10% off" on a product card or row only for an automatic discount of the products kind that covers the
  product, with its condition when it has one ("10% off · orders over $100", "10% off · 3+ items"). No crossed-out prices, no price change, no change to Google product data.
- **Admin.** Owner only (`requireAdmin({ role: "owner", mutating: true })`), hidden from Editors. Every change is
  one transaction with its audit item (`discount_created`, `discount_updated`, `discount_turned_off`,
  `discount_turned_on`); changing a code frees the old guard and claims the new one in that transaction. The
  usage counters are never written by an edit.
- **The seven codes** are copied by `scripts/seed-discounts.ts` (repeatable, `--dry-run` by default) with fixed ids,
  the same percent, whole order, no end date, no limit and the same display spelling. The table in `coupon.ts` is
  gone.

**Consequences.**

- The seed must run on a table **before** the code that no longer has the table goes live there, or the seven codes
  stop working until it does.
- A discount that targets **one strength** is stored and matched by the product's id, so renaming the product does not
  break it; **all strengths** is matched by name (so a strength added later is covered). If a targeted name or id no
  longer matches any active product, the Discounts list and the discount's page warn "No product named X any more —
  edit this discount".
- Per-discount orders cannot be listed without an index nobody needs yet; the report shows counts, the total given
  and the last use, and each order shows its discount.
- A once-per-customer limit is soft (a second email address, a changed salt).
- A scheduled start or end shows within about a minute with no save, because every public page already refreshes
  at that pace; it is not instant.

---

## ADR-045 — Customers: one per email, totals kept in the order transactions, erase on request (D49)

**Status.** Accepted 2026-12-02. Chat 21.

**Context.** Every inquiry stored its customer on the order, so a repeat customer looked like a stranger each time. The owner wants
Shopify-style Customers in the admin (list, page, notes, tags, totals), an Owner-only CSV export, and an Owner-only erase on request.

**Decision.**

- **Identity.** One customer per email address, normalised exactly like the discount rule (trim, lower-case, remove `+tag`). The
  customer's id is a **random UUID** (the URL and every link use it). A **lookup guard** item `CUSTOMERKEY#<HMAC of the normalised
email>` maps the email to that id, so the email is never a key and the key is not guessable. The HMAC reuses `RATE_LIMIT_SALT`,
  with its own prefix (no new environment variable). A salt rotation only needs the guards re-keyed
  (`scripts/backfill-customers.ts --rekey`).
- **Written with the inquiry.** The inquiry's `TransactWriteItems` puts the guard (new customer) or checks it (existing), updates the
  customer's counters and contact details with one upsert, and puts the order link. A concurrent first inquiry from the same email,
  or an erase between the read and the write, cancels the transaction on the guard step and the write runs again.
- **Totals.** _Inquired_ and _completed_ count **visible** orders only. They change only inside the order change's own transaction,
  as the difference between the order's contribution before and after (`orderCustomerSteps.ts`); the order's version condition
  makes that arithmetic safe. The link's `status` follows **every** status change. Recalculation (service and script) rebuilds
  everything from the orders.
- **Finding a customer's orders.** One link item per order in the customer's own partition. **No new index.** The list is one Query on
  `GSI1PK=CUSTOMERS`; search, sort and tag filter run in code (ADR-036).
- **Roles.** Owner and Editor: list, page, notes, tags. Owner only: export, erase, recalculate (server-enforced; hidden from Editors).
- **Export.** CSV of the current filter; no notes, no street address; formula-guarded; the audit entry (count only) is written before
  the file is handed over.
- **Erase.** Delete the guard first (a later inquiry is a new customer); replace the personal fields of every order with `[erased]`
  (name, email, phone, address, apartment, city, state, ZIP, country, the customer's own inquiry note), clear notification
  `error_message`, remove `customer_id`, delete the link; then delete the customer item. Order numbers, lines, totals and staff notes
  stay. Idempotent: re-run after a failure. The audit entry holds the customer's id and a count.
- **Audit.** Never a name, email, phone, address, note text or tag text.

**Consequences.**

- The backfill must run on a table before the build goes live there. Until then orders without a customer show no totals.
- The once-per-customer discount items (HMAC, no address) outlive an erase on purpose.
- Backups keep erased data for up to 35 days (point-in-time recovery); the confirm step says so.
- Staff notes on an order are free text and may hold personal details; erase keeps them and warns.
- Customer contact details cannot be edited by hand: a typo stays until a newer inquiry replaces it.
- Customer-only discounts are a later phase.

## ADR-046 — Settings: four Owner-only groups in DynamoDB, the code and Amplify as fallbacks (D50)

**Status.** Accepted 2026-12-02. Replaces the earlier "no Settings screen" answer (D47).

**Decision.** `/admin/settings` is Owner only and holds four groups: store details, email recipients, pause inquiries and
compliance values. Each group is one item (`SETTINGS#site` / `GROUP#<group>`), versioned with optimistic concurrency, read with
one Query, and saved in one transaction with its audit item, exactly as Content (ADR-042). No new environment variable and no AWS
change.

- **Fallbacks, never failures.** A missing, unreadable or unreachable group gives the value from the code (compliance, empty
  store details, not paused) or from Amplify (`NEXT_PUBLIC_CONTACT_EMAIL`, `INQUIRY_NOTIFICATION_TO`). Every read waits 2.5 seconds, then retries
  once for 1.5 seconds (4 seconds at most), because the first request after a deploy is a cold start; the pause check on
  submit uses the same retry. A pause that cannot be read means "not paused", so an outage never blocks an inquiry.
- **Recipients need a test.** A list is saved only after SES accepted a test email for exactly that list, proven by a marker
  item for the version it was tested against, valid 15 minutes and used up by the save that bumps the version (the app role cannot delete settings items, so nothing is deleted). Test emails are limited to 5 an hour. Accepted is not delivered, and the screen says so.
- **The pause is enforced on the server**, in both services, with its own error code (`INQUIRIES_PAUSED`, 503), before the rate
  limit. The end time is compared with the clock at each check.
- **Compliance changes are confirmed** and the server refuses them without the confirm. A minimum-age change raises an
  acknowledgement version stored in the visitor's record, so everyone confirms again. The shipped Terms and Research-Use-Only
  text follow the age; a legal page edited in Content keeps its own number and is named in the pop-up.
- **Client code gets the values by a provider**, not by a server import; the pre-paint script is built from the same values.

**Consequences.**

- `MINIMUM_AGE`, `RUO_ACKNOWLEDGEMENT_DAYS` and `RUO_STORAGE_VERSION` are gone from `site.ts`; their defaults live in
  `src/features/settings/constants/defaults.ts`.
- `NEXT_PUBLIC_CONTACT_EMAIL` is now read only as the fallback, on the server.
- A new recipient list cannot be saved on a site with email off (staging); real delivery is checked on live.
- Every public page now reads the settings once per revalidation (one Query).
- A visitor on a cached page can see the pause or its end up to a minute late; the server check is exact.
