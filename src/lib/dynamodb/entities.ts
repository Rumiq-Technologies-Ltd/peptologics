/**
 * The single-table layout (ADR-035): key formats and item builders.
 *
 * Deliberately free of runtime imports, aliases and `server-only`. The app's repositories
 * and the one-off scripts (run with plain Node) both build items here, so the two can never
 * disagree about a key format.
 *
 * Attribute names are the old Postgres column names (snake_case). That keeps the existing
 * product mapper usable unchanged. A null column is an absent attribute.
 */

export interface TableKey {
  PK: string;
  SK: string;
}

/** Index names. Created by the control chat; these must match exactly. */
export const INDEX = {
  /** Catalog (`PRODUCTS`) and orders by month (`ORDERS#yyyy-mm`). */
  primary: "GSI1",
  /** Product by slug. */
  slug: "GSI2",
  /** Notifications still `pending` or `failed`: the dead-letter list. */
  openNotifications: "GSI3",
} as const;

export const CATALOG_PARTITION = "PRODUCTS";
export const OPEN_NOTIFICATIONS_PARTITION = "NOTIF_OPEN";
/** Sparse `GSI1` partition holding every lab report, so `/lab-testing` reads them in one Query (D42). */
export const COA_REPORTS_PARTITION = "COAS";
/** Sparse `GSI1` partition holding every discount, so the admin and the public pages read them in one Query (D48). */
export const DISCOUNTS_PARTITION = "DISCOUNTS";

/** Sparse `GSI1` partition holding every customer, newest inquiry last, so the admin lists them in one Query (D49). */
export const CUSTOMERS_PARTITION = "CUSTOMERS";

/** The counter is advanced from this value, so a fresh table issues PL-001000 first. */
export const ORDER_COUNTER_START = 999;

/** Only `pending` and `failed` notifications are on the dead-letter index. */
const OPEN_NOTIFICATION_STATUSES: readonly string[] = ["pending", "failed"];

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The partition of the site settings (D50). */
export const SETTINGS_PARTITION = "SETTINGS#site";

/** Sort-key prefix of a settings group inside `SETTINGS#site`. */
export const SETTINGS_SK_PREFIX = "GROUP#";

export const keys = {
  product: (productId: string): TableKey => ({ PK: `PRODUCT#${productId}`, SK: "META" }),
  slugGuard: (slug: string): TableKey => ({ PK: `SLUG#${slug}`, SK: "GUARD" }),
  order: (orderId: string): TableKey => ({ PK: `ORDER#${orderId}`, SK: "META" }),
  orderItem: (orderId: string, productId: string): TableKey => ({
    PK: `ORDER#${orderId}`,
    SK: `ITEM#${productId}`,
  }),
  notification: (orderId: string, channel: string): TableKey => ({
    PK: `ORDER#${orderId}`,
    SK: `NOTIF#${channel}`,
  }),
  /** Staff notes sort oldest first within the order's partition (D41). */
  orderNote: (orderId: string, createdAt: string, noteId: string): TableKey => ({
    PK: `ORDER#${orderId}`,
    SK: `NOTE#${createdAt}#${noteId}`,
  }),
  /** A lab report lives in its product's partition (D42). */
  coaReport: (productId: string, reportId: string): TableKey => ({
    PK: `PRODUCT#${productId}`,
    SK: `COA#${reportId}`,
  }),
  /** One editable site section per item, grouped by page so a page is one Query (D46). */
  contentSection: (page: string, section: string): TableKey => ({
    PK: `CONTENT#${page}`,
    SK: `${CONTENT_SK_PREFIX}${section}`,
  }),
  /** One settings group per item, all in one partition so the site reads them with one Query (D50). */
  settingsGroup: (group: string): TableKey => ({
    PK: SETTINGS_PARTITION,
    SK: `${SETTINGS_SK_PREFIX}${group}`,
  }),
  /** The marker that says a recipient list had a successful test email (D50). */
  settingsRecipientsTest: { PK: SETTINGS_PARTITION, SK: "TEST#recipients" } satisfies TableKey,
  /** A discount, its code guard and its per-customer use items (D48, ADR-044). */
  discount: (discountId: string): TableKey => ({ PK: `DISCOUNT#${discountId}`, SK: "META" }),
  /** Guards a code so two discounts can never share it. `code` is the canonical form. */
  discountCode: (code: string): TableKey => ({ PK: `DISCOUNTCODE#${code}`, SK: "GUARD" }),
  /** One item per customer (hash of the normalised email) who used a once-per-customer discount. */
  discountUse: (discountId: string, customerHash: string): TableKey => ({
    PK: `DISCOUNT#${discountId}`,
    SK: `USE#${customerHash}`,
  }),
  /** A customer (a random id; D49, ADR-045), its order links (same partition) and its lookup guard. */
  customer: (customerId: string): TableKey => ({ PK: `CUSTOMER#${customerId}`, SK: "META" }),
  /** Maps the HMAC of a normalised email to its customer id. Deleted when the customer is erased. */
  customerKey: (emailHash: string): TableKey => ({ PK: `CUSTOMERKEY#${emailHash}`, SK: "GUARD" }),
  /** One link per order in the customer's partition, oldest first. */
  customerOrder: (customerId: string, createdAt: string, orderId: string): TableKey => ({
    PK: `CUSTOMER#${customerId}`,
    SK: `${CUSTOMER_SK.order}${createdAt}#${orderId}`,
  }),
  idempotency: (idempotencyKey: string): TableKey => ({
    PK: `IDEMP#${idempotencyKey}`,
    SK: "GUARD",
  }),
  /** One partition per month, so a month's log is a single Query, oldest first. */
  audit: (timestamp: string, id: string): TableKey => ({
    PK: `AUDIT#${monthOf(timestamp)}`,
    SK: `${timestamp}#${id}`,
  }),
  orderCounter: { PK: "COUNTER#order_number", SK: "META" } satisfies TableKey,
  rateLimit: (bucketKey: string, windowStartSeconds: number): TableKey => ({
    PK: `RL#${bucketKey}#${windowStartSeconds}`,
    SK: "META",
  }),
};

/** Sort-key prefixes inside an order's partition, for reading one kind of child item. */
export const ORDER_SK = { item: "ITEM#", notification: "NOTIF#", note: "NOTE#" } as const;

/** Sort-key prefix of an order link inside a customer's partition. */
export const CUSTOMER_SK = { order: "ORDER#" } as const;

/** Sort-key prefix of a lab report inside its product's partition. */
export const COA_SK_PREFIX = "COA#";

/** Sort-key prefix of a content section inside its page's partition. */
export const CONTENT_SK_PREFIX = "SECTION#";

/** GSI2 partition holding one order, so the admin can open an order by its number. */
export function orderNumberPartition(orderNumber: string): string {
  return `ORDERNO#${orderNumber}`;
}

export type Item = Record<string, unknown>;

/** Drops `undefined` and `null`: DynamoDB models a missing value as a missing attribute. */
export function compact(attributes: Record<string, unknown>): Item {
  const item: Item = {};

  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null) item[name] = value;
  }

  return item;
}

/** `PL-` plus the sequence, zero-padded to six digits. Gaps are expected and fine. */
export function formatOrderNumber(sequence: number): string {
  return `PL-${String(sequence).padStart(6, "0")}`;
}

/** The numeric part of an order number, or null if it is not one. */
export function parseOrderNumber(orderNumber: string): number | null {
  const match = /^PL-(\d+)$/.exec(orderNumber);
  return match?.[1] ? Number(match[1]) : null;
}

// --- Products ----------------------------------------------------------------

export interface ProductSource {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  category: string;
  /** Postgres `numeric` arrives as a string; a number is accepted too. */
  strength_mg: number | string;
  strength_unit: string;
  price_cents: number;
  is_blend: boolean;
  featured: boolean;
  sort_order: number;
  image_url?: string | null;
  status: string;
  deleted_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  /**
   * Optimistic-lock counter, bumped by every admin write. Items written by the
   * migration have none: a missing version counts as 0, and the first write makes it 1.
   */
  version?: number;
  /** Slugs this product used to have (D26). Each has a `slug_redirect` guard. */
  previous_slugs?: string[];
}

/** Dollars per milligram at full precision. Computed here, never taken from input. */
export function computeCostPerMg(priceCents: number, strengthMg: number): number {
  return priceCents / 100 / strengthMg;
}

/**
 * The product item plus its slug guard.
 *
 * The guard exists so that a transactional write of a new product (with
 * `attribute_not_exists` on the guard) can enforce slug uniqueness, which a
 * secondary index cannot.
 */
export function buildProductItems(product: ProductSource, now: string): Item[] {
  const strengthMg = Number(product.strength_mg);

  if (!SLUG_PATTERN.test(product.slug)) {
    throw new Error(`Product ${product.id} has an invalid slug.`);
  }
  if (!Number.isFinite(strengthMg) || strengthMg <= 0) {
    throw new Error(`Product ${product.id} has an invalid strength.`);
  }
  if (!Number.isInteger(product.price_cents) || product.price_cents < 0) {
    throw new Error(`Product ${product.id} has an invalid price.`);
  }
  if (product.strength_unit !== "mg" && product.strength_unit !== "ml") {
    throw new Error(`Product ${product.id} has an invalid strength unit.`);
  }

  const createdAt = product.created_at ?? now;

  const item = compact({
    ...keys.product(product.id),
    GSI1PK: CATALOG_PARTITION,
    // Zero-padded so the index sorts numerically; the name breaks ties.
    GSI1SK: `${String(product.sort_order).padStart(6, "0")}#${product.name}`,
    GSI2PK: `SLUG#${product.slug}`,
    entity: "product",
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    category: product.category,
    strength_mg: strengthMg,
    strength_unit: product.strength_unit,
    price_cents: product.price_cents,
    cost_per_mg: computeCostPerMg(product.price_cents, strengthMg),
    is_blend: product.is_blend,
    featured: product.featured,
    sort_order: product.sort_order,
    image_url: product.image_url,
    status: product.status,
    deleted_at: product.deleted_at,
    version: product.version ?? 1,
    previous_slugs: product.previous_slugs?.length ? product.previous_slugs : undefined,
    created_at: createdAt,
    updated_at: product.updated_at ?? createdAt,
  });

  return [item, buildLiveSlugGuard(product.slug, product.id)];
}

/**
 * The guard a retired slug keeps forever (D26). It stops any other product taking the slug,
 * and names the product it now belongs to, so a redirect never goes stale across later renames.
 */
export function buildRetiredSlugGuard(slug: string, productId: string, retiredAt: string): Item {
  return compact({
    ...keys.slugGuard(slug),
    entity: "slug_redirect",
    product_id: productId,
    slug,
    retired_at: retiredAt,
  });
}

/** The guard of a live slug. */
export function buildLiveSlugGuard(slug: string, productId: string): Item {
  return compact({ ...keys.slugGuard(slug), entity: "slug_guard", product_id: productId });
}

// --- Orders ------------------------------------------------------------------

export interface OrderSource {
  id: string;
  order_number: string;
  idempotency_key: string;
  customer_name: string;
  email: string;
  phone: string;
  address: string;
  apartment?: string | null;
  city: string;
  state: string;
  zip_code: string;
  country: string;
  notes?: string | null;
  subtotal_cents: number;
  currency: string;
  item_count: number;
  status: string;
  coupon_code?: string | null;
  discount_cents: number;
  /** Snapshot of the discount applied, so a later edit never changes a past order (D48). */
  discount_id?: string | null;
  discount_label?: string | null;
  discount_method?: string | null;
  discount_kind?: string | null;
  discount_value_type?: string | null;
  discount_value?: number | null;
  total_cents: number;
  ruo_acknowledged_at?: string | null;
  /** The customer this order belongs to (D49). Absent on orders from before customers existed, and after an erase. */
  customer_id?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  /**
   * Optimistic-lock counter, bumped by every admin write (D41). Orders created by the site
   * or by the migration have none: a missing version counts as 0.
   */
  version?: number;
}

/** UTC `yyyy-mm` of a timestamp, for the per-month order listing. */
export function monthOf(timestamp: string): string {
  return new Date(timestamp).toISOString().slice(0, 7);
}

/**
 * The order item plus its idempotency guard. The guard repeats the order id and number,
 * so a replayed submission is answered from one read.
 */
export function buildOrderItems(order: OrderSource): Item[] {
  const sortable = new Date(order.created_at).toISOString();

  const item = compact({
    ...order,
    ...keys.order(order.id),
    GSI1PK: `ORDERS#${monthOf(order.created_at)}`,
    GSI1SK: sortable,
    GSI2PK: orderNumberPartition(order.order_number),
    entity: "order",
  });

  const guard = compact({
    ...keys.idempotency(order.idempotency_key),
    entity: "idempotency_guard",
    order_id: order.id,
    order_number: order.order_number,
    created_at: order.created_at,
  });

  return [item, guard];
}

export interface OrderLineSource {
  id?: string;
  order_id: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  strength_mg: number | string;
  quantity: number;
  unit_price_cents: number;
  subtotal_cents: number;
  /** Cents of the order's discount that fall on this line. The lines add up to `discount_cents`. */
  discount_cents?: number | null;
  created_at: string;
  updated_at?: string | null;
}

export function buildOrderLineItem(line: OrderLineSource): Item {
  return compact({
    ...line,
    ...keys.orderItem(line.order_id, line.product_id),
    strength_mg: Number(line.strength_mg),
    updated_at: line.updated_at ?? line.created_at,
    entity: "order_item",
  });
}

// --- Discounts (D48, ADR-044) --------------------------------------------------

export interface DiscountTargetSource {
  product_name: string;
  /** Set for one strength: the catalog item's id. Absent means every strength, matched by name. */
  product_id?: string | null;
  /** Display only; absent for "every strength". */
  strength_mg?: number | null;
}

export interface DiscountSource {
  id: string;
  method: string;
  kind: string;
  value_type: string;
  value: number;
  targets: DiscountTargetSource[];
  min_spend_cents?: number | null;
  min_items?: number | null;
  max_uses?: number | null;
  once_per_customer: boolean;
  starts_at: string;
  ends_at?: string | null;
  turned_off: boolean;
  label: string;
  /** Canonical code, for `method = "code"`. */
  code?: string | null;
  code_display?: string | null;
  announcement?: string | null;
  version: number;
  use_count: number;
  total_discount_cents: number;
  last_used_at?: string | null;
  created_at: string;
  updated_at: string;
}

/** The discount item: `GSI1PK=DISCOUNTS`, newest-created sorts last. */
export function buildDiscountItem(discount: DiscountSource): Item {
  return compact({
    ...discount,
    ...keys.discount(discount.id),
    GSI1PK: DISCOUNTS_PARTITION,
    GSI1SK: `${new Date(discount.created_at).toISOString()}#${discount.id}`,
    entity: "discount",
  });
}

/** The guard that gives a code to one discount. */
export function buildDiscountCodeGuard(code: string, discountId: string, createdAt: string): Item {
  return compact({
    ...keys.discountCode(code),
    entity: "discount_code_guard",
    discount_id: discountId,
    created_at: createdAt,
  });
}

/** Records that a customer (by hash, never by email) has used a once-per-customer discount. */
export function buildDiscountUseItem(
  discountId: string,
  customerHash: string,
  orderId: string,
  usedAt: string,
): Item {
  return compact({
    ...keys.discountUse(discountId, customerHash),
    entity: "discount_use",
    order_id: orderId,
    used_at: usedAt,
  });
}

// --- Lab reports (D42) --------------------------------------------------------

export interface CoaReportSource {
  id: string;
  product_id: string;
  /** Null for a report issued to another company, which has no lab verification (D27). */
  lab_id?: string | null;
  /** Stored exactly as typed, apart from trimming. Absent when unverified. */
  report_code?: string | null;
  lot?: string | null;
  /** As the lab states it, for example "99.88%". */
  purity?: string | null;
  /** `/coa/<file>` or a media address. Absent on a link-only report. */
  file?: string | null;
  role: "current" | "previous" | "archived";
  previous_label?: string | null;
  version?: number;
  deleted_at?: string | null;
  created_at: string;
  updated_at?: string | null;
}

/**
 * A lab report. Every report carries the sparse `GSI1PK=COAS` keys, sorted by product then report,
 * so the public page reads all of them with one Query and no Scan.
 */
export function buildCoaReportItem(report: CoaReportSource): Item {
  return compact({
    ...report,
    ...keys.coaReport(report.product_id, report.id),
    GSI1PK: COA_REPORTS_PARTITION,
    GSI1SK: `${report.product_id}#${report.id}`,
    entity: "coa_report",
    version: report.version ?? 1,
    updated_at: report.updated_at ?? report.created_at,
  });
}

// --- Site content (D46) ------------------------------------------------------

/** An earlier version of a section, kept so staff can restore it. */
export interface ContentHistoryEntry {
  /** 0 is the text that ships in the code, kept when a section is first edited. */
  version: number;
  /** ISO 8601, UTC. Absent for version 0. */
  saved_at?: string | null;
  content: unknown;
}

export interface ContentSectionSource {
  page: string;
  section: string;
  /** The section's text, validated by the section's own schema before it is written. */
  content: unknown;
  version: number;
  /** ISO 8601, UTC. */
  updated_at: string;
  /** Newest first, a bounded number of entries. */
  history: ContentHistoryEntry[];
}

/** One editable section of the site: its current text and its recent versions. */
export function buildContentSectionItem(section: ContentSectionSource): Item {
  return compact({
    ...section,
    ...keys.contentSection(section.page, section.section),
    entity: "content_section",
  });
}

// --- Settings (D50) ---------------------------------------------------------------

/** One settings group: its current values and a version for optimistic concurrency. */
export interface SettingsGroupSource {
  group: string;
  content: Record<string, unknown>;
  version: number;
  updated_at: string;
  updated_by: string;
}

export function buildSettingsGroupItem(source: SettingsGroupSource): Item {
  return compact({
    ...source,
    ...keys.settingsGroup(source.group),
    entity: "settings_group",
  });
}

/** Proof that SES accepted a test email for exactly this list. Replaced by the next test; expires by TTL on `expires_at`. */
export interface SettingsRecipientsTestSource {
  /** SHA-256 of the sorted, lower-cased list. */
  list_hash: string;
  /**
   * The version of the recipients group the test was made against. A save only accepts a marker for
   * the version it replaces, so a marker is used up by the save that bumps the version (the app
   * role cannot delete settings items).
   */
  for_version: number;
  tested_at: string;
  /** Epoch seconds; the table's TTL attribute. */
  expires_at: number;
}

export function buildSettingsRecipientsTestItem(source: SettingsRecipientsTestSource): Item {
  return compact({ ...source, ...keys.settingsRecipientsTest, entity: "settings_test" });
}

// --- Customers (D49, ADR-045) -------------------------------------------------

/** What an inquiry tells us about the person. The customer item keeps the newest copy. */
export interface CustomerContactSource {
  name: string;
  /** As last typed. The lookup key is the HMAC of its normalised form. */
  email: string;
  phone: string;
  address: string;
  apartment?: string | null;
  city: string;
  state: string;
  zip_code: string;
  country: string;
}

export interface CustomerSource extends CustomerContactSource {
  id: string;
  /** ISO 8601, UTC. Counts every inquiry, hidden ones included. */
  first_inquiry_at: string;
  last_inquiry_at: string;
  /** Visible (not hidden as test or spam) inquiries and the estimated total of their orders. */
  inquiry_count: number;
  inquired_cents: number;
  /** Visible orders marked `completed`. */
  completed_count: number;
  completed_cents: number;
  tags?: string[];
  notes?: string | null;
  version?: number;
  created_at: string;
  updated_at: string;
}

/** `GSI1SK` of a customer: the last inquiry first-class, the id to keep it unique. */
export function customerSortKey(lastInquiryAt: string, customerId: string): string {
  return `${new Date(lastInquiryAt).toISOString()}#${customerId}`;
}

/** The whole customer item, for the backfill. The live write path upserts with `buildCustomerInquiryUpdate`. */
export function buildCustomerItem(customer: CustomerSource): Item {
  return compact({
    ...customer,
    tags: customer.tags ?? [],
    ...keys.customer(customer.id),
    GSI1PK: CUSTOMERS_PARTITION,
    GSI1SK: customerSortKey(customer.last_inquiry_at, customer.id),
    entity: "customer",
  });
}

/** The lookup guard: email hash to customer id. */
export function buildCustomerKeyItem(
  emailHash: string,
  customerId: string,
  createdAt: string,
): Item {
  return compact({
    ...keys.customerKey(emailHash),
    entity: "customer_key",
    customer_id: customerId,
    created_at: createdAt,
  });
}

export interface CustomerOrderLinkSource {
  customer_id: string;
  order_id: string;
  order_number: string;
  /** The order's own `created_at`. */
  created_at: string;
  status: string;
  total_cents: number;
  /** True while the order is hidden as test or spam. */
  hidden: boolean;
}

/** An order as the customer page lists it. No personal data: the order holds that. */
export function buildCustomerOrderLinkItem(link: CustomerOrderLinkSource): Item {
  return compact({
    ...link,
    ...keys.customerOrder(link.customer_id, link.created_at, link.order_id),
    entity: "customer_order",
  });
}

/**
 * The `UpdateItem` an inquiry runs on its customer: creates the item the first time and
 * afterwards refreshes the contact details and adds this inquiry to the counters. It never
 * touches `tags`, `notes` or `version` once set, so staff edits are never overwritten.
 */
export function buildCustomerInquiryUpdate(input: {
  customerId: string;
  contact: CustomerContactSource;
  inquiredCents: number;
  at: string;
}): {
  key: TableKey;
  update: string;
  names: Record<string, string>;
  values: Record<string, unknown>;
} {
  const { contact, customerId, at } = input;

  const set: Record<string, unknown> = {
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    address: contact.address,
    city: contact.city,
    state: contact.state,
    zip_code: contact.zip_code,
    country: contact.country,
    last_inquiry_at: at,
    updated_at: at,
    GSI1PK: CUSTOMERS_PARTITION,
    GSI1SK: customerSortKey(at, customerId),
  };
  const setIfAbsent: Record<string, unknown> = {
    id: customerId,
    entity: "customer",
    first_inquiry_at: at,
    created_at: at,
    tags: [],
  };

  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {
    ":one": 1,
    ":zero": 0,
    ":cents": input.inquiredCents,
  };
  const assignments: string[] = [];

  Object.entries(set).forEach(([field, value], index) => {
    names[`#s${index}`] = field;
    values[`:s${index}`] = value;
    assignments.push(`#s${index} = :s${index}`);
  });
  Object.entries(setIfAbsent).forEach(([field, value], index) => {
    names[`#a${index}`] = field;
    values[`:a${index}`] = value;
    assignments.push(`#a${index} = if_not_exists(#a${index}, :a${index})`);
  });

  let update = `SET ${assignments.join(", ")}`;
  if (contact.apartment) {
    names["#apt"] = "apartment";
    values[":apt"] = contact.apartment;
    update += ", #apt = :apt";
  } else {
    names["#apt"] = "apartment";
    update += " REMOVE #apt";
  }
  names["#ic"] = "inquiry_count";
  names["#iq"] = "inquired_cents";
  names["#cc"] = "completed_count";
  names["#cq"] = "completed_cents";
  update += " ADD #ic :one, #iq :cents, #cc :zero, #cq :zero";

  return { key: keys.customer(customerId), update, names, values };
}

/** The marker that replaces a customer's personal data when they are erased. */
export const ERASED_MARKER = "[erased]";

// --- Notifications -----------------------------------------------------------

export interface NotificationSource {
  id?: string;
  order_id: string;
  channel: string;
  status: string;
  provider_message_id?: string | null;
  error_message?: string | null;
  attempts: number;
  sent_at?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export function isOpenNotificationStatus(status: string): boolean {
  return OPEN_NOTIFICATION_STATUSES.includes(status);
}

/** Open notifications carry the sparse GSI3 keys; a settled one carries none. */
export function buildNotificationItem(notification: NotificationSource): Item {
  const open = isOpenNotificationStatus(notification.status);

  return compact({
    ...notification,
    ...keys.notification(notification.order_id, notification.channel),
    GSI3PK: open ? OPEN_NOTIFICATIONS_PARTITION : undefined,
    GSI3SK: open
      ? `${new Date(notification.created_at).toISOString()}#${notification.order_id}#${notification.channel}`
      : undefined,
    updated_at: notification.updated_at ?? notification.created_at,
    entity: "notification",
  });
}

// --- Staff notes (D41) -------------------------------------------------------

export interface OrderNoteSource {
  id: string;
  order_id: string;
  body: string;
  author_email: string;
  author_role: "owner" | "editor";
  /** ISO 8601, UTC. */
  created_at: string;
}

/** An internal note on an order. Written once; the application never updates or deletes it. */
export function buildOrderNoteItem(note: OrderNoteSource): Item {
  return compact({
    ...note,
    ...keys.orderNote(note.order_id, note.created_at, note.id),
    entity: "order_note",
  });
}

// --- Admin audit log (ADR-038) ------------------------------------------------

/** What an admin did. Phase 1 logs the first three; later phases add one per change. */
export type AuditAction = "sign_in" | "sign_out" | "access_denied" | (string & {});

export interface AuditSource {
  id: string;
  /** ISO 8601, UTC. */
  timestamp: string;
  /** The staff email: the only personal data the log holds. */
  actor_email: string;
  /** Null when the person is signed in but in neither group. */
  actor_role: "owner" | "editor" | null;
  action: AuditAction;
  /** What the action touched (a path or a record id), when there is one. */
  target?: string | null;
  /** For a change: each field that moved, as before and after. Product data only. */
  changes?: Record<string, { from: unknown; to: unknown }> | null;
  request_id: string;
}

export function buildAuditItem(entry: AuditSource): Item {
  return compact({
    ...entry,
    ...keys.audit(entry.timestamp, entry.id),
    entity: "audit",
  });
}
