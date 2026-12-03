import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));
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

async function openMenu(name: RegExp): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name }));
}

describe("ProductReportsManager", () => {
  it("shows current and previous reports with code, lot, purity, and the archive collapsed with its count", () => {
    renderManager();

    expect(screen.getByRole("heading", { name: /Current reports/ })).toBeInTheDocument();
    expect(screen.getByText("AX-2026-0002-BBBB")).toBeInTheDocument();
    expect(screen.getByText("99.88%")).toBeInTheDocument();
    expect(screen.getByText(/No previous certificate/)).toBeInTheDocument();

    const archivedSummary = screen.getByText("Archived (1)");
    expect(archivedSummary.closest("details")).not.toHaveAttribute("open");
  });

  it("opens the certificate from a primary link", () => {
    renderManager();
    expect(screen.getAllByRole("link", { name: /View certificate/ })[0]).toHaveAttribute(
      "href",
      "/coa/AX-2026-0002-BBBB.pdf",
    );
  });

  it("collapses empty sections to one line with the next action", async () => {
    renderManager(detail({ current: [], archived: [] }));

    expect(screen.getByText(/No lab report yet/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing archived/)).toBeInTheDocument();
    expect(screen.queryByText(/Archived \(\d\)/)).toBeInTheDocument();
    // Both the header button and the inline link open the add dialog.
    await userEvent.click(screen.getAllByRole("button", { name: "Add report" })[1]!);
    expect(await screen.findByRole("dialog", { name: "Add a lab report" })).toBeInTheDocument();
  });

  it("links to the public Lab Testing page", () => {
    renderManager();
    expect(screen.getByRole("link", { name: /View on site/ })).toHaveAttribute(
      "href",
      "/lab-testing",
    );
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
    it("asks first for the last current report, naming it, and does nothing if cancelled", async () => {
      renderManager();

      await openMenu(/Actions for Axiom AX-2026-0002-BBBB/);
      await userEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
      const dialog = screen.getByRole("dialog", { name: "Archive Axiom AX-2026-0002-BBBB?" });
      expect(dialog).toHaveTextContent("Nothing is deleted");
      expect(dialog).toHaveTextContent("so the product will have no COA");
      expect(within(dialog).getByRole("button", { name: "Archive report" }).className).not.toMatch(
        /(^|\s)bg-(destructive|red)/,
      );

      await userEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(actions.archiveReportAction).not.toHaveBeenCalled();
    });

    it("archives the last current report once confirmed, then toasts with Undo", async () => {
      actions.archiveReportAction.mockResolvedValue({
        success: true,
        message: "Archived.",
        report: report("cur", { version: 3, role: "archived" }),
      });
      renderManager();

      await openMenu(/Actions for Axiom/);
      await userEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
      await userEvent.click(screen.getByRole("button", { name: "Archive report" }));

      expect(actions.archiveReportAction).toHaveBeenCalledWith(PRODUCT_ID, "cur", 2);
      await waitFor(() =>
        expect(notify.success).toHaveBeenCalledWith(
          "Archived Axiom AX-2026-0002-BBBB.",
          expect.objectContaining({ action: expect.objectContaining({ label: "Undo" }) }),
        ),
      );
      expect(refresh).toHaveBeenCalled();
    });

    it("archives another report with no dialog, toasts Undo only after the server confirms, and Undo restores", async () => {
      let finish!: (value: unknown) => void;
      actions.archiveReportAction.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      actions.restoreReportAction.mockResolvedValue({
        success: true,
        message: "Restored.",
        report: report("two", { version: 5 }),
      });
      renderManager(
        detail({ current: [report("cur"), report("two", { reportCode: "AX-2026-0001-AAAA" })] }),
      );

      await openMenu(/Actions for Axiom AX-2026-0001-AAAA/);
      await userEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(actions.archiveReportAction).toHaveBeenCalledWith(PRODUCT_ID, "two", 2);
      expect(notify.success).not.toHaveBeenCalled();

      await act(async () =>
        finish({
          success: true,
          message: "Archived.",
          report: report("two", { version: 4, role: "archived" }),
        }),
      );
      const undo = notify.success.mock.calls[0]![1].action.onClick as () => void;
      await act(async () => undo());

      expect(actions.restoreReportAction).toHaveBeenCalledWith(PRODUCT_ID, "two", 4);
    });

    it("leaves the card and shows the error when the archive fails", async () => {
      actions.archiveReportAction.mockResolvedValue({
        success: false,
        code: "ERROR",
        message: "Unable to save the change. Please try again.",
      });
      renderManager(
        detail({ current: [report("cur"), report("two", { reportCode: "AX-2026-0001-AAAA" })] }),
      );

      await openMenu(/Actions for Axiom AX-2026-0001-AAAA/);
      await userEvent.click(screen.getByRole("menuitem", { name: "Archive" }));

      await waitFor(() =>
        expect(notify.error).toHaveBeenCalledWith(expect.stringMatching(/Unable/)),
      );
      expect(notify.success).not.toHaveBeenCalled();
      expect(screen.getByText("AX-2026-0001-AAAA")).toBeInTheDocument();
    });

    it("shows the 'Reload' message on a version conflict and refreshes", async () => {
      actions.archiveReportAction.mockResolvedValue({
        success: false,
        code: "VERSION_CONFLICT",
        message: "This report changed since you opened it. Reload.",
      });
      renderManager(
        detail({ current: [report("cur"), report("two", { reportCode: "AX-2026-0001-AAAA" })] }),
      );

      await openMenu(/Actions for Axiom AX-2026-0001-AAAA/);
      await userEvent.click(screen.getByRole("menuitem", { name: "Archive" }));

      await waitFor(() =>
        expect(notify.error).toHaveBeenCalledWith(
          "This report changed since you opened it. Reload.",
        ),
      );
      expect(refresh).toHaveBeenCalled();
    });
  });

  describe("restore", () => {
    it("restores an archived report at once and toasts after the server confirms", async () => {
      actions.restoreReportAction.mockResolvedValue({ success: true, message: "Restored." });
      renderManager();

      await userEvent.click(screen.getByText("Archived (1)"));
      await openMenu(/Actions for Bioviridian COA0009/);
      await userEvent.click(screen.getByRole("menuitem", { name: "Restore" }));

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(actions.restoreReportAction).toHaveBeenCalledWith(PRODUCT_ID, "old", 2);
      await waitFor(() =>
        expect(notify.success).toHaveBeenCalledWith(
          "Restored Bioviridian COA0009.",
          expect.anything(),
        ),
      );
    });
  });

  describe("previous certificate", () => {
    async function openArchivedMenu(): Promise<void> {
      await userEvent.click(screen.getByText("Archived (1)"));
      await openMenu(/Actions for Bioviridian COA0009/);
    }

    it("offers 'Set as previous' only for eligible archived reports", async () => {
      const { unmount } = renderManager();
      await openArchivedMenu();
      expect(screen.getByRole("menuitem", { name: "Set as previous" })).toBeInTheDocument();
      unmount();

      renderManager(detail({ eligiblePreviousIds: [] }));
      await openArchivedMenu();
      expect(screen.queryByRole("menuitem", { name: "Set as previous" })).toBeNull();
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

      await openArchivedMenu();
      await userEvent.click(screen.getByRole("menuitem", { name: "Set as previous" }));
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
      await waitFor(() =>
        expect(notify.success).toHaveBeenCalledWith("Set as the Previous certificate."),
      );
    });

    it("refuses an 'accredited' label before anything is sent", async () => {
      renderManager();

      await openArchivedMenu();
      await userEvent.click(screen.getByRole("menuitem", { name: "Set as previous" }));
      const dialog = screen.getByRole("dialog");
      await userEvent.type(within(dialog).getByLabelText(/Button label/), "Accredited certificate");

      expect(within(dialog).getByRole("alert")).toHaveTextContent(/accreditation/i);
      expect(within(dialog).getByRole("button", { name: "Set as previous" })).toBeDisabled();
      expect(actions.setPreviousReportAction).not.toHaveBeenCalled();
    });
  });
});
