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
import SettingsLayout from "@/app/admin/(protected)/settings/layout";
import SettingsNotificationsPage from "@/app/admin/(protected)/settings/notifications/page";
import SettingsInquiriesPage from "@/app/admin/(protected)/settings/inquiries/page";
import SettingsCompliancePage from "@/app/admin/(protected)/settings/compliance/page";
import SettingsGeneralRedirect from "@/app/admin/(protected)/settings/general/page";
import UnknownAdminPage from "@/app/admin/(protected)/[...unknown]/page";
import ProtectedAdminNotFound from "@/app/admin/(protected)/not-found";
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
    ["Settings: Notifications", () => SettingsNotificationsPage()],
    ["Settings: Inquiries", () => SettingsInquiriesPage()],
    ["Settings: Compliance", () => SettingsCompliancePage()],
    ["Settings frame", () => SettingsLayout({ children: null } as never)],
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

describe("Settings addresses", () => {
  it("sends /admin/settings/general to /admin/settings, so General has one page", () => {
    expect(() => SettingsGeneralRedirect()).toThrow("REDIRECT:/admin/settings");
  });
});

describe("Unknown admin addresses", () => {
  it("is Page not found for anyone signed in, and renders inside the admin frame", async () => {
    state.role = "editor";
    await expect(UnknownAdminPage()).rejects.toThrow("NOT_FOUND");

    render(<ProtectedAdminNotFound />);
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to admin home" })).toHaveAttribute(
      "href",
      "/admin",
    );
  });
});

describe("OwnerOnlyPage wording", () => {
  it("says who to ask and what an Editor can open, and lists the Owner's areas", async () => {
    render(await OwnerOnlyPage());

    const message = screen.getByText(/Ask the site owner/);
    expect(message).toHaveTextContent("Lab reports, discounts, staff, activity, settings");
    expect(message).toHaveTextContent("legal pages and compliance notices");
  });
});
