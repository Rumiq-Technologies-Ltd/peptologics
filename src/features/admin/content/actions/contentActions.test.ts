import { beforeEach, describe, expect, it, vi } from "vitest";

import { roleSatisfies, type AdminRole } from "@/lib/admin/roles";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  recordAudit: vi.fn(),
  content: { save: vi.fn(), restorePrevious: vi.fn() },
  images: { createUploadTicket: vi.fn(), finalizeUpload: vi.fn() },
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/admin/authorize.server", () => ({
  requireAdmin: mocks.requireAdmin,
  requestId: async () => "req-1",
}));
vi.mock("@/features/admin/services/audit.service", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/features/admin/content/services/container.server", () => ({
  getContentAdmin: () => ({ content: mocks.content, images: mocks.images }),
}));

import {
  finalizeContentImageUploadAction,
  requestContentImageUploadAction,
  restorePreviousSectionAction,
  saveSectionAction,
} from "@/features/admin/content/actions/contentActions";

const EDIT = { id: "x", version: 1 };
const SAVED = { success: true, data: { edit: EDIT, changed: true } };

/** The real role order, so an Editor is refused exactly as the server refuses one. */
function signedInAs(role: AdminRole): void {
  mocks.requireAdmin.mockImplementation(async (options: { role: AdminRole }) => {
    if (!roleSatisfies(role, options.role)) throw new Error("NEXT_REDIRECT /admin/no-access");
    return { email: `${role}@example.com`, role };
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.content.save.mockResolvedValue(SAVED);
  mocks.content.restorePrevious.mockResolvedValue(SAVED);
  mocks.images.createUploadTicket.mockResolvedValue({
    success: true,
    data: { key: "uploads/k", url: "u", headers: {} },
  });
  mocks.images.finalizeUpload.mockResolvedValue({
    success: true,
    data: { imageUrl: "u", key: "products/content-k.webp", width: 10, height: 20 },
  });
});

describe("access by section (D46)", () => {
  const OWNER_ONLY: [string, string][] = [
    ["legal-privacy", "page"],
    ["legal-terms", "page"],
    ["legal-shipping", "page"],
    ["legal-research-use-only", "page"],
    ["compliance", "notices"],
  ];
  const MARKETING: [string, string][] = [
    ["home", "hero"],
    ["home", "faq"],
    ["about", "main"],
    ["contact", "intro"],
    ["lab-testing", "intro"],
    ["site", "footer"],
    ["site", "shipping-promotion"],
  ];

  it.each(OWNER_ONLY)(
    "refuses an Editor on %s/%s, for a save and for a restore, and writes nothing",
    async (page, section) => {
      signedInAs("editor");

      await expect(saveSectionAction(page, section, 0, {})).rejects.toThrow("NEXT_REDIRECT");
      await expect(restorePreviousSectionAction(page, section, 1)).rejects.toThrow("NEXT_REDIRECT");

      expect(mocks.content.save).not.toHaveBeenCalled();
      expect(mocks.content.restorePrevious).not.toHaveBeenCalled();
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
    },
  );

  it.each(OWNER_ONLY)("lets the Owner edit %s/%s", async (page, section) => {
    signedInAs("owner");
    expect((await saveSectionAction(page, section, 0, {})).success).toBe(true);
  });

  it.each(MARKETING)("lets an Editor edit %s/%s", async (page, section) => {
    signedInAs("editor");
    expect((await saveSectionAction(page, section, 0, {})).success).toBe(true);
  });

  it("asks for a same-origin request on every change", async () => {
    signedInAs("owner");
    await saveSectionAction("site", "footer", 0, {});
    await restorePreviousSectionAction("site", "footer", 1);
    await requestContentImageUploadAction({ contentType: "image/png", size: 10 });
    await finalizeContentImageUploadAction("uploads/k");

    expect(mocks.requireAdmin).toHaveBeenCalledTimes(4);
    for (const [options] of mocks.requireAdmin.mock.calls) {
      expect(options).toMatchObject({ mutating: true });
    }
  });

  it("answers an unknown section as invalid, after checking the person is at least an Editor", async () => {
    signedInAs("editor");

    expect(await saveSectionAction("nope", "nothing", 0, {})).toMatchObject({
      success: false,
      code: "VALIDATION_FAILED",
    });
    expect(mocks.requireAdmin).toHaveBeenCalledWith({ role: "editor", mutating: true });
    expect(mocks.content.save).not.toHaveBeenCalled();
  });

  it("rejects a version that is not a whole number", async () => {
    signedInAs("owner");
    expect(await saveSectionAction("site", "footer", -1, {})).toMatchObject({ success: false });
    expect(await saveSectionAction("site", "footer", 1.5, {})).toMatchObject({ success: false });
  });
});

describe("refreshing the pages", () => {
  it("refreshes only the page of a page-level section", async () => {
    signedInAs("owner");
    await saveSectionAction("legal-terms", "page", 0, {});

    expect(mocks.revalidatePath.mock.calls).toEqual([["/terms"]]);
  });

  it("refreshes every public page for the footer, the shipping line and the notices", async () => {
    signedInAs("owner");

    for (const [page, section] of [
      ["site", "footer"],
      ["site", "shipping-promotion"],
      ["compliance", "notices"],
    ]) {
      mocks.revalidatePath.mockClear();
      await saveSectionAction(page!, section!, 0, {});
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
    }
  });

  it("refreshes nothing when nothing changed or the save failed", async () => {
    signedInAs("owner");

    mocks.content.save.mockResolvedValue({ success: true, data: { edit: EDIT, changed: false } });
    expect(await saveSectionAction("home", "hero", 0, {})).toMatchObject({
      success: true,
      message: "Nothing to save: no changes.",
    });

    mocks.content.save.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This section changed since you opened it. Reload.",
    });
    expect(await saveSectionAction("home", "hero", 0, {})).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("pictures", () => {
  it("is open to an Editor, audits the stored key, and refuses non-images before asking S3", async () => {
    signedInAs("editor");

    expect(
      await requestContentImageUploadAction({ contentType: "application/pdf", size: 10 }),
    ).toMatchObject({
      success: false,
    });
    expect(mocks.images.createUploadTicket).not.toHaveBeenCalled();

    expect(await finalizeContentImageUploadAction("uploads/k")).toMatchObject({
      success: true,
      width: 10,
      height: 20,
    });
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content_image_uploaded",
        target: "products/content-k.webp",
      }),
    );
  });
});
