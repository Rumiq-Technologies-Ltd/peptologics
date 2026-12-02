import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));
vi.mock("@/lib/env.client", () => ({ mediaBaseUrl: "https://media.example.test" }));

const actions = vi.hoisted(() => ({
  saveSectionAction: vi.fn(),
  restorePreviousSectionAction: vi.fn(),
  requestContentImageUploadAction: vi.fn(),
  finalizeContentImageUploadAction: vi.fn(),
}));
vi.mock("@/features/admin/content/actions/contentActions", () => actions);

import { SectionForm } from "@/features/admin/content/components/SectionForm";
import type { SectionEdit } from "@/features/admin/content/types";
import { SECTIONS } from "@/features/content/constants/registry";

function edit(overrides: Partial<SectionEdit> = {}): SectionEdit {
  return {
    id: "site/shipping-promotion",
    label: "Shipping offer line",
    description: "",
    content: SECTIONS["site/shipping-promotion"].defaults,
    version: 0,
    isDefault: true,
    unreadable: false,
    previous: null,
    updatedAt: null,
    ...overrides,
  };
}

beforeEach(() => vi.clearAllMocks());

describe("SectionForm", () => {
  it("shows the current text and says it is still the original", () => {
    render(<SectionForm edit={edit()} uploadEnabled />);

    expect(screen.getByLabelText("Shipping line")).toHaveValue(
      "Free Ground Shipping on Orders Over $200",
    );
    expect(screen.getByText(/Showing the original text/)).toBeInTheDocument();
  });

  it("explains what is wrong, with the field marked invalid, and does not submit", async () => {
    const user = userEvent.setup();
    render(<SectionForm edit={edit()} uploadEnabled />);

    const field = screen.getByLabelText("Shipping line");
    await user.clear(field);
    await user.click(screen.getByRole("button", { name: "Save and publish" }));

    expect(await screen.findByText("Enter the shipping line.")).toBeInTheDocument();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(actions.saveSectionAction).not.toHaveBeenCalled();
  });

  it("refuses markup before sending anything", async () => {
    const user = userEvent.setup();
    render(<SectionForm edit={edit()} uploadEnabled />);

    const field = screen.getByLabelText("Shipping line");
    await user.clear(field);
    await user.type(field, "Free <b>shipping</b>");
    await user.click(screen.getByRole("button", { name: "Save and publish" }));

    expect(
      await screen.findByText("Use plain text only: remove the < and > characters."),
    ).toBeInTheDocument();
    expect(actions.saveSectionAction).not.toHaveBeenCalled();
  });

  it("sends the cleaned text with the version it was opened at, then shows success and the new version", async () => {
    const user = userEvent.setup();
    actions.saveSectionAction.mockResolvedValue({
      success: true,
      message: "Saved. It is live now; pages refresh within about a minute.",
      edit: edit({
        content: { text: "Free shipping over $500" },
        version: 1,
        isDefault: false,
        previous: { version: 0, savedAt: null },
        updatedAt: "2026-12-02T12:00:00.000Z",
      }),
    });
    render(<SectionForm edit={edit()} uploadEnabled />);

    const field = screen.getByLabelText("Shipping line");
    await user.clear(field);
    await user.type(field, "  Free shipping over $500 ");
    await user.click(screen.getByRole("button", { name: "Save and publish" }));

    await waitFor(() =>
      expect(actions.saveSectionAction).toHaveBeenCalledWith("site", "shipping-promotion", 0, {
        text: "Free shipping over $500",
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Saved. It is live now");
    expect(screen.getByText(/Version 1/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restore previous" })).toBeEnabled();
  });

  it("shows the version-conflict message with a way to reload", async () => {
    const user = userEvent.setup();
    actions.saveSectionAction.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This section changed since you opened it. Reload.",
    });
    render(<SectionForm edit={edit()} uploadEnabled />);

    const field = screen.getByLabelText("Shipping line");
    await user.type(field, "!");
    await user.click(screen.getByRole("button", { name: "Save and publish" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("changed since you opened it");
    await user.click(screen.getByRole("button", { name: "Reload the latest version" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("puts a server field error on its field", async () => {
    const user = userEvent.setup();
    actions.saveSectionAction.mockResolvedValue({
      success: false,
      code: "VALIDATION_FAILED",
      message: "Check the highlighted fields and try again.",
      fieldErrors: { text: ["The shipping line must be 80 characters or fewer."] },
    });
    render(<SectionForm edit={edit()} uploadEnabled />);

    await user.type(screen.getByLabelText("Shipping line"), "!");
    await user.click(screen.getByRole("button", { name: "Save and publish" }));

    expect(
      await screen.findByText("The shipping line must be 80 characters or fewer."),
    ).toBeInTheDocument();
  });

  it("asks before restoring, then restores and shows the restored text", async () => {
    const user = userEvent.setup();
    actions.restorePreviousSectionAction.mockResolvedValue({
      success: true,
      message: "Restored the previous version.",
      edit: edit({ version: 3, isDefault: false, previous: { version: 2, savedAt: null } }),
    });
    render(
      <SectionForm
        edit={edit({
          content: { text: "Edited" },
          version: 2,
          isDefault: false,
          previous: { version: 1, savedAt: "2026-12-01T10:00:00.000Z" },
          updatedAt: "2026-12-02T10:00:00.000Z",
        })}
        uploadEnabled
      />,
    );

    await user.click(screen.getByRole("button", { name: "Restore previous" }));
    const dialog = await screen.findByRole("dialog");
    expect(actions.restorePreviousSectionAction).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/The text that is live now is kept/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Restore previous" }));

    await waitFor(() =>
      expect(actions.restorePreviousSectionAction).toHaveBeenCalledWith(
        "site",
        "shipping-promotion",
        2,
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Restored the previous version.");
    expect(screen.getByLabelText("Shipping line")).toHaveValue(
      "Free Ground Shipping on Orders Over $200",
    );
  });

  it("has nothing to restore before the first save", () => {
    render(<SectionForm edit={edit()} uploadEnabled />);
    expect(screen.getByRole("button", { name: "Restore previous" })).toBeDisabled();
  });
});

describe("SectionForm lists", () => {
  it("adds, reorders and removes FAQ questions with named buttons", async () => {
    const user = userEvent.setup();
    render(
      <SectionForm
        edit={edit({
          id: "home/faq",
          content: {
            items: [
              { question: "First?", answer: "One." },
              { question: "Second?", answer: "Two." },
            ],
          },
        })}
        uploadEnabled
      />,
    );

    expect(screen.getAllByLabelText("Question")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Move question 2 up" }));
    expect(screen.getAllByLabelText("Question")[0]).toHaveValue("Second?");

    await user.click(screen.getByRole("button", { name: "Add question" }));
    expect(screen.getAllByLabelText("Question")).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Remove question 3" }));
    expect(screen.getAllByLabelText("Question")).toHaveLength(2);
  });

  it("does not offer to add or remove the four steps", () => {
    render(
      <SectionForm
        edit={edit({ id: "home/steps", content: SECTIONS["home/steps"].defaults })}
        uploadEnabled
      />,
    );

    expect(screen.getAllByLabelText("Title")).toHaveLength(4);
    expect(screen.queryByRole("button", { name: /Add step/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove step/ })).not.toBeInTheDocument();
  });

  it("edits a legal page as blocks and names the phrases that link", () => {
    render(
      <SectionForm
        edit={edit({ id: "legal-terms/page", content: SECTIONS["legal-terms/page"].defaults })}
        uploadEnabled
      />,
    );

    expect(screen.getByLabelText("Title")).toHaveValue("Terms of Use");
    expect(screen.getByText(/turn into links/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add list" })).toBeInTheDocument();
  });
});
