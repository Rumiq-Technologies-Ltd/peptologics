import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env.client", () => ({ mediaBaseUrl: "https://media.example.test" }));

const actions = vi.hoisted(() => ({
  addReportAction: vi.fn(),
  updateReportAction: vi.fn(),
  requestFileUploadAction: vi.fn(),
  finalizeFileUploadAction: vi.fn(),
}));
vi.mock("@/features/admin/lab-reports/actions/coaActions", () => actions);

import { CoaReportDialog } from "@/features/admin/lab-reports/components/CoaReportDialog";
import type { AdminCoaReport } from "@/features/admin/lab-reports/types";

const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";
const onDone = vi.fn();
const onClose = vi.fn();

function renderAdd(over: { linkOnly?: boolean } = {}) {
  return render(
    <CoaReportDialog
      open
      onClose={onClose}
      onDone={onDone}
      productId={PRODUCT_ID}
      productName="Ipamorelin"
      linkOnly={over.linkOnly ?? false}
      uploadEnabled
    />,
  );
}

const EXISTING: AdminCoaReport = {
  id: "r1",
  productId: PRODUCT_ID,
  labId: "axiom",
  reportCode: "AX-2026-0001-AAAA",
  lot: "L1",
  purity: "99.51%",
  file: null,
  role: "current",
  previousLabel: null,
  version: 4,
  deletedAt: null,
  createdAt: "2026-11-29T00:00:00.000Z",
  updatedAt: "2026-11-29T00:00:00.000Z",
};

async function chooseLab(option: string): Promise<void> {
  await userEvent.click(screen.getByRole("combobox", { name: "Laboratory" }));
  await userEvent.click(await screen.findByRole("option", { name: new RegExp(option) }));
}

beforeEach(() => vi.clearAllMocks());

async function fill(label: RegExp, value: string) {
  await userEvent.type(screen.getByLabelText(label), value);
}

describe("add", () => {
  it("shows specific errors and sends nothing when the form is empty", async () => {
    renderAdd();

    await userEvent.click(screen.getByRole("button", { name: "Add report" }));

    expect(await screen.findByText("Choose the laboratory.")).toBeInTheDocument();
    expect(actions.addReportAction).not.toHaveBeenCalled();
  });

  it("names the lab's code format when the code does not match", async () => {
    renderAdd();

    await chooseLab("Axiom");
    await fill(/Report code/, "COA0009");
    await fill(/^Lot/, "L1");
    await fill(/^Purity/, "99.5%");
    await userEvent.click(screen.getByRole("button", { name: "Add report" }));

    expect(await screen.findByText("Axiom codes look like AX-2026-0001-AAAA.")).toBeInTheDocument();
    expect(actions.addReportAction).not.toHaveBeenCalled();
  });

  it("refuses an accreditation claim and a purity that is not as the lab states it", async () => {
    renderAdd();

    await chooseLab("Bioviridian");
    await fill(/Report code/, "COA0009");
    await fill(/^Lot/, "Accredited lot");
    await fill(/^Purity/, "99.888%");
    await userEvent.click(screen.getByRole("button", { name: "Add report" }));

    expect(await screen.findByText(/Remove any accreditation claim/)).toBeInTheDocument();
    expect(screen.getByText(/as the lab states it, for example/)).toBeInTheDocument();
    expect(actions.addReportAction).not.toHaveBeenCalled();
  });

  it("sends a valid report exactly as typed, and tells the page it is done", async () => {
    actions.addReportAction.mockResolvedValue({ success: true, message: "Report added." });
    renderAdd();

    await chooseLab("Bioviridian");
    await fill(/Report code/, "COA0009");
    await fill(/^Lot/, "TEST-LOT-03");
    await fill(/^Purity/, "99.72%");
    await userEvent.click(screen.getByRole("button", { name: "Add report" }));

    await waitFor(() => expect(actions.addReportAction).toHaveBeenCalled());
    expect(actions.addReportAction).toHaveBeenCalledWith(
      PRODUCT_ID,
      expect.objectContaining({
        labId: "bioviridian",
        reportCode: "COA0009",
        lot: "TEST-LOT-03",
        purity: "99.72%",
      }),
    );
    expect(onDone).toHaveBeenCalledWith({ success: true, message: "Report added." });
  });

  it("hides the code for another company's report, and requires its file", async () => {
    renderAdd();

    await chooseLab("Another company");
    expect(screen.queryByLabelText(/Report code/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Add report" }));
    expect(await screen.findByText(/Add the report's file/)).toBeInTheDocument();
  });

  it("shows server errors on their fields", async () => {
    actions.addReportAction.mockResolvedValue({
      success: false,
      code: "VALIDATION_FAILED",
      message: "Check the highlighted fields and try again.",
      fieldErrors: {
        reportCode: ["This product already has that report. If it is archived, restore it."],
      },
    });
    renderAdd();

    await chooseLab("Axiom");
    await fill(/Report code/, "AX-2026-0001-AAAA");
    await fill(/^Lot/, "L1");
    await fill(/^Purity/, "99.5%");
    await userEvent.click(screen.getByRole("button", { name: "Add report" }));

    expect(await screen.findByText(/already has that report/)).toBeInTheDocument();
    expect(screen.getByText("Check the highlighted fields and try again.")).toBeInTheDocument();
  });

  it("offers no file for a link-only (PL3 / PL2 / Elora) product", () => {
    renderAdd({ linkOnly: true });

    expect(screen.getByText(/link-only: customers are sent to the lab/)).toBeInTheDocument();
    expect(screen.queryByText("Upload file")).toBeNull();
  });

  it("closes without saving on Cancel and on Escape", async () => {
    renderAdd();

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalled();
    expect(actions.addReportAction).not.toHaveBeenCalled();
  });
});

describe("edit", () => {
  function renderEdit(report = EXISTING) {
    return render(
      <CoaReportDialog
        open
        onClose={onClose}
        onDone={onDone}
        productId={PRODUCT_ID}
        productName="Ipamorelin"
        linkOnly={false}
        uploadEnabled
        report={report}
      />,
    );
  }

  it("starts on Lot when editing, not on the read-only code", async () => {
    renderEdit();

    await waitFor(() => expect(screen.getByLabelText(/^Lot/)).toHaveFocus());
    expect(screen.getByLabelText(/Report code/)).not.toHaveFocus();
  });

  it("keeps the lab and code fixed, and saves lot and purity with the report's version", async () => {
    actions.updateReportAction.mockResolvedValue({ success: true, message: "Saved." });
    renderEdit();

    expect(screen.getByLabelText(/Report code/)).toHaveAttribute("readonly");
    expect(screen.getByLabelText(/Report code/).className).toContain("bg-ink-50");
    expect(screen.queryByRole("combobox", { name: "Laboratory" })).toBeNull();

    await userEvent.clear(screen.getByLabelText(/^Lot/));
    await userEvent.type(screen.getByLabelText(/^Lot/), "L9");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(actions.updateReportAction).toHaveBeenCalled());
    expect(actions.updateReportAction).toHaveBeenCalledWith(
      PRODUCT_ID,
      "r1",
      4,
      expect.objectContaining({ lot: "L9", purity: "99.51%", reportCode: "AX-2026-0001-AAAA" }),
    );
  });

  it("offers a button label only for the previous certificate", () => {
    const { unmount } = renderEdit();
    expect(screen.queryByLabelText(/Button label/)).toBeNull();
    unmount();

    renderEdit({ ...EXISTING, role: "previous" });
    expect(screen.getByLabelText(/Button label/)).toBeInTheDocument();
  });
});
