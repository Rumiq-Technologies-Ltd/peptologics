import { describe, expect, it } from "vitest";

import {
  actionLabel,
  contentSubject,
  describeChanges,
  isSafeText,
  OTHER_COMPANY_REPORT,
  reportActionLabel,
  reportSubjectName,
  sentenceOfChange,
  settingsSubject,
  staffSubject,
} from "./activityLabels";

describe("describeChanges: orders", () => {
  it("reads a status change in words", () => {
    expect(
      describeChanges("order_status_changed", { status: { from: "new", to: "contacted" } }),
    ).toEqual([{ label: "status", from: "New", to: "Contacted" }]);
  });

  it("never shows a note id", () => {
    expect(describeChanges("order_note_added", { noteId: { from: null, to: "abc-123" } })).toEqual(
      [],
    );
  });
});

describe("describeChanges: products", () => {
  it("shows price as dollars, status and featured in words, and a name", () => {
    expect(
      describeChanges("product_updated", {
        priceCents: { from: 14900, to: 15900 },
        status: { from: "active", to: "archived" },
        featured: { from: false, to: true },
        name: { from: "Sample A", to: "Sample B" },
      }),
    ).toEqual([
      { label: "name", from: "Sample A", to: "Sample B" },
      { label: "price", from: "$149.00", to: "$159.00" },
      { label: "status", from: "Active", to: "Archived" },
      { label: "featured", from: "Off", to: "On" },
    ]);
  });

  it("says a description or photo changed without showing it, and never shows the display order", () => {
    const shown = describeChanges("product_updated", {
      description: { from: "old text", to: "new text" },
      imageUrl: { from: "a.webp", to: "b.webp" },
      sortOrder: { from: 1000, to: 2000 },
    });
    expect(shown).toEqual([
      { label: "description", from: null, to: null },
      { label: "photo", from: null, to: null },
    ]);
  });
});

describe("describeChanges: lab reports, discounts, settings, staff, customers", () => {
  it("shows a lab report's lot and kind, and only says the file changed", () => {
    expect(
      describeChanges("coa_report_updated", {
        lot: { from: "L1", to: "L2" },
        file: { from: "k/old.pdf", to: "k/new.pdf" },
        role: { from: "current", to: "archived" },
      }),
    ).toEqual([
      { label: "lot", from: "L1", to: "L2" },
      { label: "kind", from: "Current", to: "Archived" },
      { label: "certificate file", from: null, to: null },
    ]);
  });

  it("shows a discount's value in the unit the same change names, and nothing guessed otherwise", () => {
    expect(
      describeChanges("discount_updated", {
        valueType: { from: "percent", to: "percent" },
        value: { from: 10, to: 15 },
        endsAt: { from: null, to: "2026-12-31T00:00:00.000Z" },
      }),
    ).toEqual([
      { label: "type of value", from: "percentage", to: "percentage" },
      { label: "value", from: "10%", to: "15%" },
      { label: "end", from: null, to: "31 Dec 2026" },
    ]);

    expect(describeChanges("discount_updated", { value: { from: 10, to: 15 } })).toEqual([
      { label: "value", from: null, to: null },
    ]);
  });

  it("shows the minimum age and the reminder, and never the store details or recipient list", () => {
    expect(
      describeChanges("settings_saved", {
        version: { from: 1, to: 2 },
        minimum_age: { from: 21, to: 18 },
        reminder_days: { from: 30, to: 60 },
        ack_version: { from: 1, to: 2 },
      }),
    ).toEqual([
      { label: "minimum age", from: "21", to: "18" },
      { label: "research-use reminder", from: "30 days", to: "60 days" },
    ]);

    const hidden = describeChanges("settings_saved", {
      contact_email: { from: "old@example.com", to: "new@example.com" },
      phone: { from: "555 0100", to: "555 0199" },
      address: { from: "1 Road", to: "2 Road" },
      addresses: { from: "a@example.com", to: "b@example.com" },
      message: { from: "back soon", to: "away" },
    });
    expect(hidden.every((change) => change.from === null && change.to === null)).toBe(true);
    expect(JSON.stringify(hidden)).not.toMatch(/example\.com|555|Road|back soon/);
  });

  it("shows a role change", () => {
    expect(
      describeChanges("staff_role_changed", { role: { from: "editor", to: "owner" } }),
    ).toEqual([{ label: "role", from: "Editor", to: "Owner" }]);
  });

  it("shows no note text or tag names for a customer, only the fact and the tag count", () => {
    expect(
      describeChanges("customer_notes_updated", { notes: { from: "private words", to: "saved" } }),
    ).toEqual([{ label: "note", from: null, to: null }]);
    expect(describeChanges("customer_tags_updated", { tags: { from: null, to: 3 } })).toEqual([
      { label: "number of tags", from: null, to: "3" },
    ]);
  });

  it("leaves the 'kind' change out of archive and restore lines: the verb already says it", () => {
    expect(
      describeChanges("coa_report_archived", { role: { from: "current", to: "archived" } }),
    ).toEqual([]);
    expect(
      describeChanges("coa_report_restored", { role: { from: "archived", to: "current" } }),
    ).toEqual([]);
    // An edit still reports what changed.
    expect(
      describeChanges("coa_report_updated", { role: { from: "current", to: "previous" } }),
    ).toEqual([{ label: "kind", from: "Current", to: "Previous" }]);
  });

  it("shows nothing for an action it has no rule for", () => {
    expect(describeChanges("customer_erased", { name: { from: "Ada", to: "[erased]" } })).toEqual(
      [],
    );
    expect(describeChanges("mystery_action", { x: { from: 1, to: 2 } })).toEqual([]);
    expect(describeChanges("product_updated", null)).toEqual([]);
    expect(describeChanges("product_updated", [])).toEqual([]);
  });
});

describe("the second guard: no personal data even from an allowed field", () => {
  it("drops an email address, a long text and control characters, leaving only that it changed", () => {
    const shown = describeChanges("product_updated", {
      name: { from: "Ada <ada@example.com>", to: "x".repeat(200) },
      slug: { from: "ok-slug", to: "line\nbreak" },
      category: { from: "peptide", to: "blend" },
    });

    expect(shown).toEqual([
      { label: "name", from: null, to: null },
      { label: "web address", from: null, to: null },
      { label: "category", from: "Peptide", to: "Blend" },
    ]);
  });

  it("keeps a safe earlier value but drops an unsafe one on its own", () => {
    expect(
      describeChanges("product_updated", { name: { from: "ada@example.com", to: "Sample" } }),
    ).toEqual([{ label: "name", from: null, to: "Sample" }]);
  });

  it("is a plain rule on its own", () => {
    expect(isSafeText("Sample 10 mg")).toBe(true);
    expect(isSafeText("a@b.co")).toBe(false);
    expect(isSafeText("")).toBe(false);
    expect(isSafeText("x".repeat(61))).toBe(false);
    expect(isSafeText("a\tb")).toBe(false);
  });
});

describe("sentences, names and verbs", () => {
  it("writes a change as words", () => {
    expect(sentenceOfChange({ label: "price", from: "$149.00", to: "$159.00" })).toBe(
      "price from $149.00 to $159.00",
    );
    expect(sentenceOfChange({ label: "number of tags", from: null, to: "3" })).toBe(
      "number of tags set to 3",
    );
    expect(sentenceOfChange({ label: "photo", from: null, to: null })).toBe("photo");
  });

  it("names content sections, settings groups and staff, and nothing it does not know", () => {
    expect(contentSubject("home/hero")).toBe("Home › Top of the page");
    expect(contentSubject("legal-terms/page")).toBe("Terms of Use");
    expect(contentSubject("nope/none")).toBeNull();
    expect(settingsSubject("compliance")).toBe("Compliance");
    expect(settingsSubject("whatever")).toBeNull();
    expect(staffSubject("ed@example.com (sub-ed)")).toBe("ed@example.com");
    expect(staffSubject("not an email (x)")).toBeNull();
  });

  it("labels the known actions and puts any other in its own words", () => {
    expect(actionLabel("product_reordered")).toBe("Reordered the product list");
    expect(actionLabel("coa_report_archived")).toBe("Archived lab report");
    expect(actionLabel("content_saved")).toBe("Edited");
    expect(actionLabel("order_viewed")).toBe("Viewed order");
    expect(actionLabel("something_new_happened")).toBe("Something new happened");
  });
});

describe("reportSubjectName", () => {
  it("is the lab's short name and the code when both exist", () => {
    expect(reportSubjectName("Bioviridian", "COA9401")).toBe("Bioviridian COA9401");
  });

  it("is a plain phrase for a report with no lab, no code, or neither (another company's)", () => {
    expect(reportSubjectName(undefined, null)).toBe("another company's report");
    expect(reportSubjectName(undefined, "COA9401")).toBe(OTHER_COMPANY_REPORT);
    expect(reportSubjectName("Bioviridian", null)).toBe(OTHER_COMPANY_REPORT);
    expect(reportSubjectName("Bioviridian", "")).toBe(OTHER_COMPANY_REPORT);
  });

  it("drops 'lab report' from the verb for another company's report, and only then", () => {
    const other = `${reportSubjectName(undefined, null)} on BPC-157 10 mg`;
    expect(reportActionLabel("coa_report_added", other)).toBe("Added");
    expect(reportActionLabel("coa_report_updated", other)).toBe("Updated");
    expect(reportActionLabel("coa_report_archived", other)).toBe("Archived");
    expect(reportActionLabel("coa_report_restored", other)).toBe("Restored");

    // A normal report and the not-found fallback keep the full verb.
    expect(reportActionLabel("coa_report_archived", "Bioviridian COA9401 on PL3 30 mg")).toBe(
      "Archived lab report",
    );
    expect(reportActionLabel("coa_report_added", "a lab report on a product")).toBe(
      "Added lab report",
    );
    expect(reportActionLabel("coa_report_added", null)).toBe("Added lab report");
  });
});
