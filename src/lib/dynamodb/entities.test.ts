import { describe, expect, it } from "vitest";

import {
  COA_SK_PREFIX,
  CONTENT_SK_PREFIX,
  buildContentSectionItem,
  buildCoaReportItem,
  buildLiveSlugGuard,
  buildNotificationItem,
  buildRetiredSlugGuard,
  buildOrderItems,
  buildOrderNoteItem,
  buildOrderLineItem,
  buildProductItems,
  formatOrderNumber,
  keys,
  parseOrderNumber,
  type OrderSource,
  type ProductSource,
} from "@/lib/dynamodb/entities";

const NOW = "2026-11-24T10:00:00.000Z";

const product: ProductSource = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "bpc-157-10mg",
  name: "BPC-157",
  description: null,
  category: "peptide",
  strength_mg: "10.000",
  strength_unit: "mg",
  price_cents: 5000,
  is_blend: false,
  featured: true,
  sort_order: 20,
  image_url: "/products/bpc-157-10mg.webp",
  status: "active",
};

const order: OrderSource = {
  id: "22222222-2222-4222-8222-222222222222",
  order_number: "PL-001000",
  idempotency_key: "33333333-3333-4333-8333-333333333333",
  customer_name: "Ada",
  email: "ada@example.com",
  phone: "5551234567",
  address: "1 Main St",
  apartment: null,
  city: "Austin",
  state: "TX",
  zip_code: "78701",
  country: "US",
  notes: null,
  subtotal_cents: 5000,
  currency: "USD",
  item_count: 1,
  status: "new",
  coupon_code: null,
  discount_cents: 0,
  total_cents: 5000,
  created_at: "2026-11-24T23:30:00.123456+00:00",
  updated_at: "2026-11-24T23:30:00.123456+00:00",
};

describe("order numbers", () => {
  it("formats and parses PL- numbers, zero-padded to six digits", () => {
    expect(formatOrderNumber(1000)).toBe("PL-001000");
    expect(parseOrderNumber("PL-001234")).toBe(1234);
    expect(parseOrderNumber("nonsense")).toBeNull();
  });
});

describe("buildProductItems", () => {
  it("writes the catalog keys, the slug key and a guard, and computes cost_per_mg itself", () => {
    const [item, guard] = buildProductItems(
      { ...product, cost_per_mg: 999 } as ProductSource & { cost_per_mg: number },
      NOW,
    );

    expect(item).toMatchObject({
      PK: `PRODUCT#${product.id}`,
      SK: "META",
      GSI1PK: "PRODUCTS",
      GSI1SK: "000020#BPC-157",
      GSI2PK: "SLUG#bpc-157-10mg",
      strength_mg: 10,
      cost_per_mg: 5,
    });
    expect(guard).toMatchObject({ PK: "SLUG#bpc-157-10mg", SK: "GUARD", product_id: product.id });
  });

  it("omits null columns instead of storing them", () => {
    const [item] = buildProductItems(product, NOW);
    expect(item).not.toHaveProperty("description");
  });

  it.each([
    ["an invalid slug", { slug: "Not A Slug" }],
    ["a zero strength", { strength_mg: 0 }],
    ["a fractional price", { price_cents: 10.5 }],
    ["an unknown unit", { strength_unit: "kg" }],
  ])("refuses %s", (_label, override) => {
    expect(() => buildProductItems({ ...product, ...override }, NOW)).toThrow();
  });
});

describe("buildOrderItems", () => {
  it("files the order under its UTC month and repeats the identity on the guard", () => {
    const [item, guard] = buildOrderItems(order);

    expect(item).toMatchObject({
      PK: `ORDER#${order.id}`,
      SK: "META",
      GSI1PK: "ORDERS#2026-11",
      GSI1SK: "2026-11-24T23:30:00.123Z",
      // Lets the admin open an order by its number.
      GSI2PK: "ORDERNO#PL-001000",
      // The original timestamp is kept verbatim.
      created_at: order.created_at,
    });
    expect(guard).toMatchObject({
      PK: `IDEMP#${order.idempotency_key}`,
      SK: "GUARD",
      order_id: order.id,
      order_number: "PL-001000",
    });
  });
});

describe("notification and line items", () => {
  const base = { order_id: order.id, channel: "email", attempts: 0, created_at: NOW };

  it("keeps pending and failed notifications on the sparse dead-letter index", () => {
    for (const status of ["pending", "failed"]) {
      expect(buildNotificationItem({ ...base, status })).toMatchObject({
        GSI3PK: "NOTIF_OPEN",
        GSI3SK: `${NOW}#${order.id}#email`,
      });
    }
  });

  it("takes sent and skipped notifications off the index", () => {
    for (const status of ["sent", "skipped"]) {
      const item = buildNotificationItem({ ...base, status });
      expect(item).not.toHaveProperty("GSI3PK");
      expect(item).not.toHaveProperty("GSI3SK");
    }
  });

  it("makes one line per product by sort key", () => {
    const line = buildOrderLineItem({
      order_id: order.id,
      product_id: product.id,
      product_name: "BPC-157",
      product_slug: product.slug,
      strength_mg: "10.000",
      quantity: 2,
      unit_price_cents: 5000,
      subtotal_cents: 10000,
      created_at: NOW,
    });

    expect(line).toMatchObject({ ...keys.orderItem(order.id, product.id), strength_mg: 10 });
  });
});

describe("admin product items (D26, D35)", () => {
  it("starts a product at version 1 and carries retired slugs", () => {
    const [item] = buildProductItems({ ...product, previous_slugs: ["old-bpc-10mg"] }, NOW);
    expect(item).toMatchObject({ version: 1, previous_slugs: ["old-bpc-10mg"] });

    const [plain] = buildProductItems(product, NOW);
    expect(plain).not.toHaveProperty("previous_slugs");
  });

  it("keeps a version the caller supplies", () => {
    expect(buildProductItems({ ...product, version: 7 }, NOW)[0]).toMatchObject({ version: 7 });
  });

  it("keeps a retired slug on its guard key and names the product it now belongs to", () => {
    expect(buildRetiredSlugGuard("old-bpc-10mg", "p-1", NOW)).toEqual({
      PK: "SLUG#old-bpc-10mg",
      SK: "GUARD",
      entity: "slug_redirect",
      product_id: "p-1",
      slug: "old-bpc-10mg",
      retired_at: NOW,
    });
  });

  it("builds a live guard on the same key a retired one uses", () => {
    expect(buildLiveSlugGuard("bpc-157-10mg", "p-1")).toEqual({
      PK: "SLUG#bpc-157-10mg",
      SK: "GUARD",
      entity: "slug_guard",
      product_id: "p-1",
    });
  });
});

describe("staff notes (D41)", () => {
  it("files a note under its order, oldest first by sort key", () => {
    const item = buildOrderNoteItem({
      id: "note-1",
      order_id: order.id,
      body: "Called, no answer.",
      author_email: "editor@example.com",
      author_role: "editor",
      created_at: "2026-11-28T10:00:00.000Z",
    });

    expect(item).toMatchObject({
      PK: `ORDER#${order.id}`,
      SK: "NOTE#2026-11-28T10:00:00.000Z#note-1",
      entity: "order_note",
      body: "Called, no answer.",
    });
  });

  it("keeps the order's version optional so copied orders need none", () => {
    const [item] = buildOrderItems(order);
    expect(item).not.toHaveProperty("version");
  });
});

describe("lab reports (D42)", () => {
  const source = {
    id: "r1",
    product_id: "p1",
    lab_id: "axiom",
    report_code: "AX-2026-0001-AAAA",
    lot: "L1",
    purity: "99.51%",
    file: "/coa/a.pdf",
    role: "current" as const,
    created_at: "2026-11-29T00:00:00.000Z",
  };

  it("lives in its product's partition and on the sparse COAS partition of GSI1", () => {
    const item = buildCoaReportItem(source);

    expect(item).toMatchObject({
      PK: "PRODUCT#p1",
      SK: "COA#r1",
      GSI1PK: "COAS",
      GSI1SK: "p1#r1",
      entity: "coa_report",
      report_code: "AX-2026-0001-AAAA",
      version: 1,
      updated_at: "2026-11-29T00:00:00.000Z",
    });
  });

  it("drops absent values, so an unverified report has no code and a link-only one no file", () => {
    const item = buildCoaReportItem({ ...source, lab_id: null, report_code: null, file: null });

    expect(item).not.toHaveProperty("lab_id");
    expect(item).not.toHaveProperty("report_code");
    expect(item).not.toHaveProperty("file");
  });

  it("never collides with the product's own item or an order's keys", () => {
    expect(keys.coaReport("p1", "r1")).not.toEqual(keys.product("p1"));
    expect(keys.coaReport("p1", "r1").PK).toBe(keys.product("p1").PK);
    expect(keys.coaReport("p1", "r1").SK.startsWith(COA_SK_PREFIX)).toBe(true);
  });
});

describe("content sections (D46)", () => {
  it("groups a page's sections in one partition, so a page is one Query", () => {
    expect(keys.contentSection("home", "faq")).toEqual({ PK: "CONTENT#home", SK: "SECTION#faq" });
    expect(keys.contentSection("home", "hero").PK).toBe(keys.contentSection("home", "faq").PK);
    expect(keys.contentSection("home", "faq").SK.startsWith(CONTENT_SK_PREFIX)).toBe(true);
  });

  it("builds the item with its text, version and history, and no index keys", () => {
    const item = buildContentSectionItem({
      page: "site",
      section: "footer",
      content: { description: "d", legalLine: "l" },
      version: 2,
      updated_at: "2026-12-02T10:00:00.000Z",
      history: [
        { version: 1, saved_at: "2026-12-01T10:00:00.000Z", content: { description: "x" } },
      ],
    });

    expect(item).toMatchObject({
      PK: "CONTENT#site",
      SK: "SECTION#footer",
      entity: "content_section",
      version: 2,
      content: { description: "d", legalLine: "l" },
      history: [{ version: 1 }],
    });
    expect(item).not.toHaveProperty("GSI1PK");
  });
});
