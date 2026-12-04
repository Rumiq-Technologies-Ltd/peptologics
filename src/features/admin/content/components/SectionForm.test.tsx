import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));
// The 3D canvas is not under test and has no WebGL in jsdom.
vi.mock("@/features/home/components/HeroVisual", () => ({ HeroVisual: () => null }));

import {
  NO_CHANGES_MESSAGE,
  PUBLISHED_MESSAGE,
  RESTORED_MESSAGE,
  SectionForm,
} from "@/features/admin/content/components/SectionForm";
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

/** Opens the "…" menu and chooses Restore previous; returns the confirm dialog. */
async function openRestore(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "More actions" }));
  await user.click(screen.getByRole("menuitem", { name: "Restore previous…" }));
  return screen.findByRole("dialog");
}

const SAVED = {
  version: 2,
  isDefault: false,
  previous: { version: 1, savedAt: "2026-12-01T10:00:00.000Z" },
  updatedAt: "2026-12-02T10:00:00.000Z",
} as const;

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
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(PUBLISHED_MESSAGE));
    expect(screen.getByText(/Version 1/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    expect(screen.getByRole("menuitem", { name: "Restore previous…" })).not.toHaveAttribute(
      "aria-disabled",
      "true",
    );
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
    expect(notify.error).toHaveBeenCalledWith("This section changed since you opened it. Reload.");
    expect(notify.success).not.toHaveBeenCalled();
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

    const dialog = await openRestore(user);
    expect(actions.restorePreviousSectionAction).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/The text that is live now is kept/)).toBeInTheDocument();
    // Neutral, not red: restoring loses nothing.
    expect(within(dialog).getByRole("button", { name: "Restore previous" }).className).not.toMatch(
      /(^|\s)bg-(destructive|danger|red)/,
    );

    await user.click(within(dialog).getByRole("button", { name: "Restore previous" }));

    await waitFor(() =>
      expect(actions.restorePreviousSectionAction).toHaveBeenCalledWith(
        "site",
        "shipping-promotion",
        2,
      ),
    );
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(RESTORED_MESSAGE));
    expect(screen.getByLabelText("Shipping line")).toHaveValue(
      "Free Ground Shipping on Orders Over $200",
    );
  });

  it("has nothing to restore before the first save, and says so in the menu", async () => {
    const user = userEvent.setup();
    render(<SectionForm edit={edit()} uploadEnabled />);

    await user.click(screen.getByRole("button", { name: "More actions" }));
    const item = screen.getByRole("menuitem", { name: /Restore previous/ });
    expect(item).toHaveAttribute("aria-disabled", "true");
    expect(item).toHaveTextContent("no earlier version yet");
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

describe("SectionForm header bar", () => {
  it("stays at the top with the breadcrumb, a live-page link and the one Save control", () => {
    render(
      <SectionForm
        edit={edit({
          id: "home/hero",
          label: "Top of the page",
          content: SECTIONS["home/hero"].defaults,
        })}
        uploadEnabled
      />,
    );

    const bar = screen.getByRole("banner");
    expect(bar.className).toContain("sticky");
    // Below the 56px admin top bar, never under it.
    expect(bar.className).toContain("top-14");
    expect(within(bar).getByRole("heading", { level: 1, name: "Top of the page" })).toBeVisible();
    const crumbs = within(bar).getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Content" })).toHaveAttribute(
      "href",
      "/admin/content",
    );
    expect(crumbs).toHaveTextContent("Home page");
    const live = within(bar).getByRole("link", { name: /View live page/ });
    expect(live).toHaveAttribute("href", "/");
    expect(live).toHaveAttribute("target", "_blank");
    expect(screen.getAllByRole("button", { name: "Save and publish" })).toHaveLength(1);
  });

  it("points a legal page at its own public address, with no extra breadcrumb step", () => {
    render(
      <SectionForm
        edit={edit({ id: "legal-terms/page", content: SECTIONS["legal-terms/page"].defaults })}
        uploadEnabled
      />,
    );
    expect(screen.getByRole("link", { name: /View live page/ })).toHaveAttribute("href", "/terms");
    expect(
      screen.getByRole("navigation", { name: "Breadcrumb" }).querySelectorAll("li"),
    ).toHaveLength(1);
  });
});

describe("SectionForm saving feedback", () => {
  it("keeps what was typed and shows an error toast when the save fails", async () => {
    const user = userEvent.setup();
    actions.saveSectionAction.mockResolvedValue({
      success: false,
      code: "ERROR",
      message: "We could not save this. Please try again.",
    });
    render(<SectionForm edit={edit()} uploadEnabled />);

    const field = screen.getByLabelText("Shipping line");
    await user.clear(field);
    await user.type(field, "Free shipping over $300");
    await user.click(screen.getByRole("button", { name: "Save and publish" }));

    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith("We could not save this. Please try again."),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(field).toHaveValue("Free shipping over $300");
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
  });

  it("says nothing was saved, rather than published, when the text did not change", async () => {
    const user = userEvent.setup();
    actions.saveSectionAction.mockResolvedValue({
      success: true,
      message: NO_CHANGES_MESSAGE,
      edit: edit({ version: 0 }),
    });
    render(<SectionForm edit={edit()} uploadEnabled />);

    await user.click(screen.getByRole("button", { name: "Save and publish" }));

    await waitFor(() => expect(notify.info).toHaveBeenCalledWith(NO_CHANGES_MESSAGE));
    expect(notify.success).not.toHaveBeenCalled();
  });
});

describe("SectionForm unsaved-changes guard", () => {
  function leave(): boolean {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it("does not warn when nothing was changed, nor when a change is typed back", async () => {
    const user = userEvent.setup();
    render(<SectionForm edit={edit()} uploadEnabled />);

    expect(leave()).toBe(false);
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();

    const field = screen.getByLabelText("Shipping line");
    await user.type(field, "!");
    expect(leave()).toBe(true);
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();

    await user.type(field, "{Backspace}");
    expect(leave()).toBe(false);
  });

  it("stops warning once the text is saved", async () => {
    const user = userEvent.setup();
    actions.saveSectionAction.mockResolvedValue({
      success: true,
      message: "Saved.",
      edit: edit({ ...SAVED, content: { text: "Free Ground Shipping on Orders Over $200!" } }),
    });
    render(<SectionForm edit={edit()} uploadEnabled />);

    await user.type(screen.getByLabelText("Shipping line"), "!");
    expect(leave()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Save and publish" }));

    await waitFor(() => expect(notify.success).toHaveBeenCalled());
    expect(leave()).toBe(false);
  });

  it("warns on the restore confirm that unsaved changes will be lost", async () => {
    const user = userEvent.setup();
    render(<SectionForm edit={edit({ content: { text: "Edited" }, ...SAVED })} uploadEnabled />);

    await user.type(screen.getByLabelText("Shipping line"), "!");
    const dialog = await openRestore(user);
    expect(dialog).toHaveTextContent("Changes you have not saved will be lost.");
  });
});

describe("SectionForm legal block list", () => {
  const legalEdit = () =>
    edit({ id: "legal-terms/page", content: SECTIONS["legal-terms/page"].defaults });

  function toggles(): HTMLElement[] {
    return screen
      .getAllByRole("button", { expanded: false })
      .concat(screen.queryAllByRole("button", { expanded: true }));
  }

  it("starts with every block collapsed, each showing its type and first line", () => {
    render(<SectionForm edit={legalEdit()} uploadEnabled />);

    const blocks = SECTIONS["legal-terms/page"].defaults.blocks;
    const rows = screen
      .getAllByRole("button", { expanded: false })
      .filter((button) => /^\d+\. (Heading|Paragraph|List)/.test(button.textContent ?? ""));
    expect(rows).toHaveLength(blocks.length);
    expect(screen.queryAllByRole("button", { expanded: true })).toHaveLength(0);
    expect(rows[0]).toHaveTextContent(/^1\. (Heading|Paragraph|List)/);
    // The first line of the first block is visible without opening it.
    const first = blocks[0]!;
    const line =
      first.type === "heading" ? first.text : first.type === "paragraph" ? first.text : "";
    if (line) expect(rows[0]!.textContent).toContain(line.slice(0, 30));
    expect(toggles().length).toBeGreaterThan(0);
  });

  it("opens and closes a block with the keyboard", async () => {
    const user = userEvent.setup();
    render(<SectionForm edit={legalEdit()} uploadEnabled />);

    const [first] = screen
      .getAllByRole("button", { expanded: false })
      .filter((button) => /^1\./.test(button.textContent ?? ""));
    first!.focus();
    await user.keyboard("{Enter}");
    expect(first).toHaveAttribute("aria-expanded", "true");
    await user.keyboard(" ");
    expect(first).toHaveAttribute("aria-expanded", "false");
  });

  it("expands and collapses every block at once", async () => {
    const user = userEvent.setup();
    render(<SectionForm edit={legalEdit()} uploadEnabled />);

    await user.click(screen.getByRole("button", { name: "Expand all" }));
    expect(
      screen
        .queryAllByRole("button", { expanded: false })
        .filter((b) => /^\d+\./.test(b.textContent ?? "")),
    ).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(screen.queryAllByRole("button", { expanded: true })).toHaveLength(0);
  });

  it("adds a block already open, then moves and removes blocks with named buttons", async () => {
    const user = userEvent.setup();
    render(
      <SectionForm
        edit={edit({
          id: "legal-terms/page",
          content: {
            eyebrow: "Legal",
            title: "Terms",
            blocks: [
              { type: "heading", text: "One" },
              { type: "paragraph", lead: "", text: "Two" },
            ],
          },
        })}
        uploadEnabled
      />,
    );

    await user.click(screen.getByRole("button", { name: "Add heading" }));
    const third = screen
      .getAllByRole("button", { expanded: true })
      .find((button) => /^3\./.test(button.textContent ?? ""));
    expect(third).toBeDefined();
    expect(third).toHaveTextContent("3. Heading");

    await user.click(screen.getByRole("button", { name: "Move paragraph 2 up" }));
    expect(
      screen
        .getAllByRole("button")
        .some((button) => /^1\. Paragraph/.test(button.textContent ?? "")),
    ).toBe(true);

    screen.getByRole("button", { name: "Remove heading 3" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("button", { name: "Remove heading 3" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^3\./ })).not.toBeInTheDocument();
  });

  it("opens a block that has a problem when Save finds it", async () => {
    const user = userEvent.setup();
    render(
      <SectionForm
        edit={edit({
          id: "legal-terms/page",
          content: {
            eyebrow: "Legal",
            title: "Terms",
            blocks: [{ type: "heading", text: "" }],
          },
        })}
        uploadEnabled
      />,
    );

    const row = screen.getByRole("button", { name: /^1\. Heading/ });
    expect(row).toHaveAttribute("aria-expanded", "false");
    await user.click(screen.getByRole("button", { name: "Save and publish" }));

    await waitFor(() => expect(row).toHaveAttribute("aria-expanded", "true"));
    expect(actions.saveSectionAction).not.toHaveBeenCalled();
  });
});

describe("SectionForm preview", () => {
  it("draws the unsaved text with the public component and saves nothing", async () => {
    const user = userEvent.setup();
    render(<SectionForm edit={edit()} uploadEnabled />);

    expect(screen.queryByRole("region", { name: "Preview" })).not.toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: "Preview" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await user.clear(screen.getByLabelText("Shipping line"));
    await user.type(screen.getByLabelText("Shipping line"), "Free shipping on everything");
    await user.click(toggle);

    const preview = screen.getByRole("region", { name: "Preview" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(preview).toHaveTextContent("not saved or published");
    expect(within(preview).getAllByText("Free shipping on everything").length).toBeGreaterThan(0);

    // It follows what is typed next.
    await user.type(screen.getByLabelText("Shipping line"), " today");
    expect(
      within(preview).getAllByText("Free shipping on everything today").length,
    ).toBeGreaterThan(0);

    expect(actions.saveSectionAction).not.toHaveBeenCalled();
    expect(actions.restorePreviousSectionAction).not.toHaveBeenCalled();

    await user.click(toggle);
    expect(screen.queryByRole("region", { name: "Preview" })).not.toBeInTheDocument();
  });

  it("previews a page intro and a legal page from the unsaved values", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <SectionForm
        edit={edit({ id: "about/hero", content: SECTIONS["about/hero"].defaults })}
        uploadEnabled
      />,
    );
    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "A new about title");
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(
      within(screen.getByRole("region", { name: "Preview" })).getByRole("heading", {
        level: 1,
        name: "A new about title",
      }),
    ).toBeInTheDocument();
    unmount();

    render(
      <SectionForm
        edit={edit({ id: "legal-terms/page", content: SECTIONS["legal-terms/page"].defaults })}
        uploadEnabled
      />,
    );
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(
      within(screen.getByRole("region", { name: "Preview" })).getByRole("heading", { level: 1 }),
    ).toHaveTextContent("Terms of Use");
  });

  it("offers no preview for sections whose public text is written inline in its page", () => {
    for (const id of [
      "home/steps",
      "home/standards",
      "home/faq",
      "about/main",
      "about/aside",
    ] as const) {
      const { unmount } = render(
        <SectionForm edit={edit({ id, content: SECTIONS[id].defaults })} uploadEnabled />,
      );
      expect(screen.queryByRole("button", { name: "Preview" }), id).not.toBeInTheDocument();
      unmount();
    }
  });

  it("keeps links inside the preview from taking the editor away", async () => {
    const user = userEvent.setup();
    render(
      <SectionForm
        edit={edit({ id: "home/hero", content: SECTIONS["home/hero"].defaults })}
        uploadEnabled
      />,
    );
    await user.click(screen.getByRole("button", { name: "Preview" }));

    const inert = screen.getByRole("region", { name: "Preview of the page" }).firstElementChild!;
    expect(inert).toHaveAttribute("inert");
    fireEvent.click(within(inert as HTMLElement).getAllByRole("link", { hidden: true })[0]!);
    expect(actions.saveSectionAction).not.toHaveBeenCalled();
  });
});
