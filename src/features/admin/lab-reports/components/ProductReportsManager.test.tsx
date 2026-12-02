import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/env.client", () => ({ mediaBaseUrl: "https://media.example.test" }));

const actions = vi.hoisted(() => ({
  addReportAction: vi.fn(),
  updateReportAction: vi.fn(),
  archiveReportAction: vi.fn(),
  restoreReportAction: vi.fn(),
  setPreviousReportAction: vi.fn(),
  requestFileUploadAction: vi.fn(),
  finalizeFileUploadAction: vi.fn(),
}));
vi.mock("@/features/admin/lab-reports/actions/coaActions", () => actions);

import { ProductReportsManager } from "@/features/admin/lab-reports/components/ProductReportsManager";
import type { AdminCoaReport, CoaProductDetail } from "@/features/admin/lab-reports/types";

const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";

function report(id: string, over: Partial<AdminCoaReport> = {}): AdminCoaReport {
  return {
    id,
    productId: PRODUCT_ID,
    labId: "axiom",
    reportCode: "AX-2026-0002-BBBB",
    lot: "IPA10-260201-010",
    purity: "99.88%",
    file: "/coa/AX-2026-0002-BBBB.pdf",
    role: "current",
    previousLabel: null,
    version: 2,
    deletedAt: null,
    createdAt: "2026-11-29T00:00:00.000Z",
    updatedAt: "2026-11-29T00:00:00.000Z",
    ...over,
  };
}

const OLD = report("old", {
  labId: "bioviridian",
  reportCode: "COA0009",
  lot: "TEST-LOT-03",
  purity: "99.72%",
  file: "/coa/ipamorelin-10mg.webp",
  role: "archived",
  deletedAt: "2026-11-29T00:00:00.000Z",
});

function detail(over: Partial<CoaProductDetail> = {}): CoaProductDetail {
  return {
    product: {
      id: PRODUCT_ID,
      name: "Ipamorelin",
      slug: "ipamorelin-10mg",
      status: "active",
      strength: 10,
      strengthUnit: "mg",
    },
    current: [report("cur")],
    previous: null,
    archived: [OLD],
    previousShows: false,
    eligiblePreviousIds: ["old"],
    linkOnly: false,
    ...over,
  };
}

function renderManager(d = detail()) {
  return render(<ProductReportsManager detail={d} uploadEnabled />);
}

beforeEach(() => vi.clearAllMocks());

describe("ProductReportsManager", () => {
  it("shows current, previous and archived reports with their lot, purity and code", () => {
    renderManager();

    expect(screen.getByRole("heading", { name: /Current reports/ })).toBeInTheDocument();
    expect(screen.getByText("AX-2026-0002-BBBB")).toBeInTheDocument();
    expect(screen.getByText("99.88%")).toBeInTheDocument();
    expect(screen.getByText("COA0009")).toBeInTheDocument();
    expect(screen.getByText("No previous certificate")).toBeInTheDocument();
  });

  it("shows an empty state and a prompt when the product has no report", () => {
    renderManager(detail({ current: [], archived: [] }));

    expect(screen.getByText("No lab report yet")).toBeInTheDocument();
    expect(screen.getByText("Nothing archived")).toBeInTheDocument();
  });

  it("warns that a previous certificate is not showing when the rule is not met", () => {
    renderManager(detail({ previous: report("prev", { role: "previous" }), previousShows: false }));

    expect(screen.getByText(/Not shown on Lab Testing/)).toBeInTheDocument();
  });

  it("explains PL3, PL2 and Elora are link-only", () => {
    renderManager(detail({ linkOnly: true }));

    expect(screen.getByText(/PL3, PL2 and Elora reports are link-only/)).toBeInTheDocument();
  });

  describe("archive", () => {
    it("asks first, naming the report, and does nothing if cancelled", async () => {
      renderManager();

      await userEvent.click(
        screen.getByRole("button", { name: /Archive Axiom AX-2026-0002-BBBB/ }),
      );
      const dialog = screen.getByRole("dialog", { name: "Archive Axiom AX-2026-0002-BBBB?" });
      expect(dialog).toHaveTextContent("Nothing is deleted");
      expect(dialog).toHaveTextContent("so the product will have no COA");

      await userEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(actions.archiveReportAction).not.toHaveBeenCalled();
    });

    it("archives with the report's version once confirmed, then refreshes", async () => {
      actions.archiveReportAction.mockResolvedValue({ success: true, message: "Archived." });
      renderManager();

      await userEvent.click(screen.getByRole("button", { name: /Archive Axiom/ }));
      await userEvent.click(screen.getByRole("button", { name: "Archive report" }));

      expect(actions.archiveReportAction).toHaveBeenCalledWith(PRODUCT_ID, "cur", 2);
      expect(await screen.findByText("Archived.")).toBeInTheDocument();
      expect(refresh).toHaveBeenCalled();
    });

    it("does not warn about 'no COA' when another current report remains", async () => {
      renderManager(
        detail({ current: [report("cur"), report("two", { reportCode: "AX-2026-0001-AAAA" })] }),
      );

      await userEvent.click(screen.getAllByRole("button", { name: /Archive Axiom/ })[0]!);

      expect(screen.getByRole("dialog")).not.toHaveTextContent("no COA");
    });

    it("closes on Escape without acting", async () => {
      renderManager();

      await userEvent.click(screen.getByRole("button", { name: /Archive Axiom/ }));
      await userEvent.keyboard("{Escape}");

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(actions.archiveReportAction).not.toHaveBeenCalled();
    });

    it("says 'Reload' on a version conflict and refreshes", async () => {
      actions.archiveReportAction.mockResolvedValue({
        success: false,
        code: "VERSION_CONFLICT",
        message: "This report changed since you opened it. Reload.",
      });
      renderManager();

      await userEvent.click(screen.getByRole("button", { name: /Archive Axiom/ }));
      await userEvent.click(screen.getByRole("button", { name: "Archive report" }));

      expect(
        await screen.findByText("This report changed since you opened it. Reload."),
      ).toBeInTheDocument();
      expect(refresh).toHaveBeenCalled();
    });
  });

  describe("restore", () => {
    it("restores an archived report behind its own confirmation", async () => {
      actions.restoreReportAction.mockResolvedValue({ success: true, message: "Restored." });
      renderManager();

      await userEvent.click(screen.getByRole("button", { name: /Restore Bioviridian COA0009/ }));
      expect(
        screen.getByRole("dialog", { name: "Restore Bioviridian COA0009?" }),
      ).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Restore report" }));

      expect(actions.restoreReportAction).toHaveBeenCalledWith(PRODUCT_ID, "old", 2);
    });
  });

  describe("previous certificate", () => {
    it("offers 'Set as previous' only for eligible archived reports", () => {
      const { unmount } = renderManager();
      expect(
        screen.getByRole("button", { name: /Set as previous Bioviridian COA0009/ }),
      ).toBeInTheDocument();
      unmount();

      renderManager(detail({ eligiblePreviousIds: [] }));
      expect(screen.queryByRole("button", { name: /Set as previous/ })).toBeNull();
    });

    it("sets it with a custom label, and names the report it replaces", async () => {
      actions.setPreviousReportAction.mockResolvedValue({
        success: true,
        message: "Set as the Previous certificate.",
      });
      renderManager(
        detail({
          previous: report("prev", {
            role: "previous",
            reportCode: "COA0003",
            labId: "bioviridian",
          }),
        }),
      );

      await userEvent.click(
        screen.getByRole("button", { name: /Set as previous Bioviridian COA0009/ }),
      );
      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveTextContent("Bioviridian COA0003 goes back to the Archived list.");

      await userEvent.type(
        within(dialog).getByLabelText(/Button label/),
        "Previous certificate · 10 mg lot",
      );
      await userEvent.click(within(dialog).getByRole("button", { name: "Set as previous" }));

      expect(actions.setPreviousReportAction).toHaveBeenCalledWith(
        PRODUCT_ID,
        "old",
        2,
        "Previous certificate · 10 mg lot",
      );
    });

    it("refuses an 'accredited' label before anything is sent", async () => {
      renderManager();

      await userEvent.click(screen.getByRole("button", { name: /Set as previous/ }));
      const dialog = screen.getByRole("dialog");
      await userEvent.type(within(dialog).getByLabelText(/Button label/), "Accredited certificate");

      expect(within(dialog).getByRole("alert")).toHaveTextContent(/accreditation/i);
      expect(within(dialog).getByRole("button", { name: "Set as previous" })).toBeDisabled();
      expect(actions.setPreviousReportAction).not.toHaveBeenCalled();
    });
  });
});
