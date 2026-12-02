# Admin Phase 5 plan: Content (D35, D36, D46)

Owner: control chat (plan) + one worker chat (code, [Chat 18](./chat-18-admin-phase5-content.md)). Status:
**approved 2026-12-02 (D46)**. Lab-report changes from the boss's new reports are **paused** (waiting on the boss)
and are not part of this phase.

## Goal

Staff change the site's words (and one picture) from `/admin`, without a developer and without a code push.
D36: **fixed sections**: each page keeps its layout; only set text and image slots are editable. No page builder.

## Decisions (D46, owner 2026-12-02)

| #   | Decision                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Editable sections:** home (hero text and buttons, "how it works" steps, standards block, FAQ list), about page, contact page intro, lab-testing intro, the shipping promotion line, footer text |
| 2   | **Legal pages** (privacy, terms, shipping, research-use-only) and **compliance notices**: editable by the **Owner only**                                                                          |
| 3   | **Publishing:** saving goes live at once (pages refresh within about a minute, D39), with one-click **Restore previous** per section                                                              |
| 4   | **Images:** only the pictures inside the editable sections. Today that is one: the standards-block picture on the home page. The home hero stays the 3D scene; the about page has no pictures     |
| 5   | **Google text** (page titles and descriptions): **later**, not in Phase 5                                                                                                                         |
| 6   | **Elora link-only:** the admin's link-only rule for lab reports also covers `elora-*` (no PDF or image stored or shown), like PL3/PL2 (D22, D25)                                                  |
| 7   | **Roles:** Owner and Editor edit the marketing sections (D35); legal and compliance text Owner only                                                                                               |

## Design

1. **Storage:** one DynamoDB item per section (`CONTENT#<page>` / `SECTION#<name>`), versioned like products
   and orders, plus the last few versions kept for Restore. **Today's text in code is the default**: a section
   nobody edited looks exactly as now, and a missing or unreadable item can never blank a page.
2. **Admin:** `/admin/content` → pages → sections; each section is a short form with only its fields. Plain text
   only (no HTML), length limits per field, list editing for steps and FAQ (add, remove, reorder). The one picture
   uses the existing product-image upload path (S3 + CloudFront, WebP).
3. **Public pages read the content** through a service with the code defaults; pages that are static today
   (about, contact, legal) become revalidated every 60 seconds like the home page; the footer and the shipping
   line appear on every page, so every page reads them.
4. **Compliance notices** are used on the site, in share images and in the two confirmation emails: one source,
   so an Owner edit changes all of them.
5. **Audit:** every save and restore is in the audit log (who, which section, when). Customer data is never involved.
6. **FAQ** also feeds Google's FAQ data on the home page; it must stay equal to the visible FAQ.

## Delivery and cost

- One work item, one push to staging (D43); owner tests on staging; then one release to live.
- No new AWS services or settings: a few DynamoDB items, cents a month.
- Risks: a typo is live within a minute → Restore previous, the audit log, Owner-only legal text. A save that
  fails validation changes nothing. Pages fall back to the code text if the table is unreachable.
- Naming rule (D23, D25): staff text is free text, and there is deliberately no blocklist (D25); the rule applies
  to staff by hand.
