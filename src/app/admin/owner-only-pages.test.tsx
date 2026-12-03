import { beforeEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@testing-library/react";

import { roleSatisfies, type AdminRole } from "@/lib/admin/roles";

const state = vi.hoisted(() => ({ role: "editor" as "owner" | "editor" }));

/** The real redirect target and the real role order: an Editor is sent where requireAdmin sends them. */
vi.mock("@/lib/admin/authorize.server", () => ({
  requireAdmin: async (options: { role: AdminRole }) => {
    if (!roleSatisfies(state.role, options.role)) throw new Error("REDIRECT:/admin/owner-only");
    return { sub: "s", email: `${state.role}@example.com`, role: state.role };
  },
  requestId: async () => "req-1",
}));
vi.mock("@/lib/dynamodb/client.server", () => ({
  getDocumentClient: () => ({}),
  getTableName: () => "test-table",
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/features/admin/staff/services/container.server", () => ({
  getStaffService: () => null,
}));
vi.mock("@/features/admin/activity/services/container.server", () => ({
  getActivityService: () => ({ list: vi.fn(), latest: vi.fn() }),
}));
vi.mock("@/features/admin/lab-reports/services/container.server", () => ({
  getCoaAdmin: () => ({}),
}));
vi.mock("@/features/admin/discounts/services/container.server", () => ({
  getDiscountAdmin: () => ({ list: vi.fn(), get: vi.fn() }),
}));
vi.mock("@/features/admin/discounts/services/catalogChoices.server", () => ({
  loadCatalogChoices: vi.fn(),
}));
vi.mock("@/features/content/constants/registry", async (importOriginal) => importOriginal());
vi.mock("@/features/admin/content/services/container.server", () => ({
  getContentAdmin: () => ({}),
}));
vi.mock("@/features/admin/settings/services/container.server", () => ({
  getSettingsAdmin: () => ({ getOverview: vi.fn() }),
}));

import DiscountsPage from "@/app/admin/(protected)/discounts/page";
import NewDiscountPage from "@/app/admin/(protected)/discounts/new/page";
import EditDiscountPage from "@/app/admin/(protected)/discounts/[id]/page";
import ActivityPage from "@/app/admin/(protected)/activity/page";
import LabReportsPage from "@/app/admin/(protected)/lab-reports/page";
import OwnerOnlyPage from "@/app/admin/(protected)/owner-only/page";
import SettingsPage from "@/app/admin/(protected)/settings/page";
import StaffPage from "@/app/admin/(protected)/staff/page";
import { SECTIONS } from "@/features/content/constants/registry";
import ContentSectionPage from "@/app/admin/(protected)/content/[page]/[section]/page";

/** Any section the registry marks Owner only (a legal page or a compliance notice). */
function ownerOnlySection(): { page: string; section: string } {
  const [id] = Object.entries(SECTIONS).find(([, section]) => section.access === "owner") ?? [];
  if (!id) throw new Error("expected at least one Owner-only section");
  const [page, section] = id.split("/");
  return { page, section };
}

beforeEach(() => {
  state.role = "editor";
});

describe("Owner-only areas", () => {
  it.each([
    ["Staff", () => StaffPage()],
    ["Settings", () => SettingsPage()],
    ["Discounts", () => DiscountsPage({ searchParams: Promise.resolve({}) } as never)],
    ["New discount", () => NewDiscountPage()],
    [
      "Edit discount",
      () =>
        EditDiscountPage({
          params: Promise.resolve({ id: "x" }),
          searchParams: Promise.resolve({}),
        } as never),
    ],
    ["Activity", () => ActivityPage({ searchParams: Promise.resolve({}) } as never)],
    ["Lab reports", () => LabReportsPage({ searchParams: Promise.resolve({}) } as never)],
    [
      "Legal content",
      () =>
        ContentSectionPage({
          params: Promise.resolve(ownerOnlySection()),
        } as never),
    ],
  ])("sends an Editor on %s to the Owner-only message, not the admin home", async (_name, open) => {
    await expect(open()).rejects.toThrow("REDIRECT:/admin/owner-only");
  });
});

describe("OwnerOnlyPage", () => {
  it("tells an Editor that only the Owner can open the page, with a link back home", async () => {
    render(await OwnerOnlyPage());

    expect(
      screen.getByRole("heading", { name: "Only the Owner can open this page" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to admin home" })).toHaveAttribute(
      "href",
      "/admin",
    );
  });

  it("sends an Owner who lands there to the admin home", async () => {
    state.role = "owner";
    await expect(OwnerOnlyPage()).rejects.toThrow("REDIRECT:/admin");
  });
});
