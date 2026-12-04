import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/admin" }));
const search = vi.hoisted(() => vi.fn());
vi.mock("@/features/admin/search/actions/searchActions", () => ({ searchAdminAction: search }));

import type { SearchOutcome } from "@/features/admin/search/types";

import CommandMenu from "./CommandMenu";
import { ThemeProvider } from "./ThemeProvider";
import { CommandMenuLauncher } from "./CommandMenuLauncher";

const found = (over: Partial<Extract<SearchOutcome, { success: true }>> = {}): SearchOutcome => ({
  success: true,
  partial: false,
  groups: [
    {
      type: "products",
      label: "Products",
      results: [{ id: "p1", title: "PL3 30 mg", subtitle: "pl3-30mg", href: "/admin/products/p1" }],
    },
    {
      type: "customers",
      label: "Customers",
      results: [
        {
          id: "c1",
          title: "Ada Example",
          subtitle: "ada@example.com",
          href: "/admin/customers/c1",
        },
      ],
    },
  ],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  search.mockResolvedValue(found());
});

function Harness({ role = "owner" as "owner" | "editor" }) {
  const [open, setOpen] = useState(true);
  return <CommandMenu role={role} open={open} onOpenChange={setOpen} returnFocusTo={() => null} />;
}

async function typeInto(text: string): Promise<void> {
  await userEvent.type(screen.getByRole("combobox", { name: "Search or type a command" }), text);
}

describe("the palette's theme commands", () => {
  it("offers Theme: Light, Dark and Follow my computer to every role, and applies one", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider initial="light">
        <Harness role="editor" />
      </ThemeProvider>,
    );
    const dialog = within(screen.getByRole("dialog", { name: "Search and commands" }));
    for (const name of ["Theme: Light", "Theme: Dark", "Theme: Follow my computer"]) {
      expect(dialog.getByRole("option", { name })).toBeInTheDocument();
    }

    await user.click(dialog.getByRole("option", { name: "Theme: Dark" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(router.push).not.toHaveBeenCalled();
    document.documentElement.classList.remove("dark");
  });

  it("finds them by typing 'dark'", async () => {
    render(<Harness role="editor" />);
    await typeInto("dark");
    expect(screen.getByRole("option", { name: "Theme: Dark" })).toBeInTheDocument();
  });
});

describe("the palette's commands", () => {
  it("shows an Owner every page and action, grouped", () => {
    render(<Harness role="owner" />);

    const dialog = within(screen.getByRole("dialog", { name: "Search and commands" }));
    for (const name of [
      "Go to Orders",
      "Go to Discounts",
      "Go to Settings › Compliance",
      "Add product",
      "Create discount",
      "Invite staff",
    ]) {
      expect(dialog.getByRole("option", { name })).toBeInTheDocument();
    }
    expect(dialog.getByText("Go to")).toBeInTheDocument();
    expect(dialog.getByText("Actions")).toBeInTheDocument();
  });

  it("never shows an Editor an Owner-only page or action", () => {
    render(<Harness role="editor" />);

    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("option", { name: "Go to Orders" })).toBeInTheDocument();
    for (const name of [
      /Discounts/,
      /Lab reports/,
      /Staff/,
      /Activity/,
      /Settings/,
      /Create discount/,
      /Invite staff/,
    ]) {
      expect(dialog.queryByRole("option", { name })).not.toBeInTheDocument();
    }
  });

  it("filters the commands as you type, with no server call for one character", async () => {
    render(<Harness />);

    await typeInto("s");
    expect(screen.getByText("Type 2 or more characters to search.")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(search).not.toHaveBeenCalled();
  });

  it("opens a command with Enter and closes", async () => {
    render(<Harness />);

    await typeInto("compli");
    await userEvent.keyboard("{Enter}");

    expect(router.push).toHaveBeenCalledWith("/admin/settings/compliance");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("the highlighted item", () => {
  const selectedOption = () =>
    screen.queryAllByRole("option").find((o) => o.getAttribute("aria-selected") === "true");

  it("is the first result once the search answers, so Enter opens it", async () => {
    render(<Harness />);
    await typeInto("pl3");
    // No command matches, so nothing is listed until the server answers.
    expect(selectedOption()).toBeUndefined();

    await waitFor(() => expect(screen.getByText("PL3 30 mg")).toBeInTheDocument());
    await waitFor(() => expect(selectedOption()).toHaveTextContent("PL3 30 mg"));

    await userEvent.keyboard("{Enter}");
    expect(router.push).toHaveBeenCalledWith("/admin/products/p1");
  });

  it("stays on a command that is still listed when results arrive, and Enter runs it", async () => {
    document.documentElement.classList.remove("dark");
    render(
      <ThemeProvider initial="light">
        <Harness />
      </ThemeProvider>,
    );
    await typeInto("theme: dark");
    await waitFor(() => expect(search).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText("PL3 30 mg")).toBeInTheDocument());

    expect(selectedOption()).toHaveTextContent("Theme: Dark");
    await userEvent.keyboard("{Enter}");
    expect(document.documentElement).toHaveClass("dark");
    document.documentElement.classList.remove("dark");
  });

  it("still has an item highlighted after typing, the search answering and the list settling (Enter runs it)", async () => {
    document.documentElement.classList.remove("dark");
    render(
      <ThemeProvider initial="light">
        <Harness />
      </ThemeProvider>,
    );
    await typeInto("theme: dark");
    // Wait past the leaving group's exit, the search answering, and the list settling.
    await new Promise((resolve) => setTimeout(resolve, 600));
    await waitFor(() => expect(screen.getByText("PL3 30 mg")).toBeInTheDocument());

    expect(selectedOption()).toHaveTextContent("Theme: Dark");
    await userEvent.keyboard("{Enter}");
    expect(document.documentElement).toHaveClass("dark");
    document.documentElement.classList.remove("dark");
  });

  it("moves to the first visible item when the selected one is filtered out", async () => {
    render(<Harness />);
    expect(selectedOption()).toHaveTextContent("Go to Dashboard");

    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(selectedOption()).toHaveTextContent("Go to Customers");

    await typeInto("staf");
    await waitFor(() => expect(selectedOption()).toHaveTextContent("Go to Staff"));
  });
});

describe("searching", () => {
  it("waits for a pause in typing, then searches once with the whole text", async () => {
    render(<Harness />);

    await typeInto("pl3");
    expect(search).not.toHaveBeenCalled();

    await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
    expect(search).toHaveBeenCalledWith("pl3");
  });

  it("shows the results grouped by type, with a name and a detail, and opens one", async () => {
    render(<Harness />);

    await typeInto("ada");
    const dialog = within(screen.getByRole("dialog"));
    expect(await dialog.findByText("Products")).toBeInTheDocument();
    expect(dialog.getByText("Customers")).toBeInTheDocument();
    expect(dialog.getByText("ada@example.com")).toBeInTheDocument();

    await userEvent.click(dialog.getByRole("option", { name: /Ada Example/ }));
    expect(router.push).toHaveBeenCalledWith("/admin/customers/c1");
  });

  it("announces how many results there are", async () => {
    render(<Harness />);
    await typeInto("pl3");
    await waitFor(() => expect(screen.getByText("2 results found")).toBeInTheDocument());
  });

  it("keeps one request in flight: later text waits, and only the latest is searched next", async () => {
    let finishFirst: (value: SearchOutcome) => void = () => undefined;
    search.mockImplementationOnce(
      () =>
        new Promise<SearchOutcome>((resolve) => {
          finishFirst = resolve;
        }),
    );
    render(<Harness />);

    await typeInto("pl");
    await waitFor(() => expect(search).toHaveBeenCalledTimes(1));

    await typeInto("3x");
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(search).toHaveBeenCalledTimes(1);

    await act(async () => finishFirst(found({ groups: [] })));
    await waitFor(() => expect(search).toHaveBeenCalledTimes(2));
    expect(search).toHaveBeenLastCalledWith("pl3x");
  });

  it("says there are no results, in words", async () => {
    search.mockResolvedValue({ success: true, groups: [], partial: false });
    render(<Harness />);

    await typeInto("zzzz");

    expect(await screen.findByText(/No results for “zzzz”/)).toBeInTheDocument();
  });

  it("shows a clear error, and a note when only part of the search worked", async () => {
    search.mockResolvedValueOnce({
      success: false,
      message: "Search is not available right now. Try again in a moment.",
    });
    const { unmount } = render(<Harness />);
    await typeInto("pl3");
    expect(await screen.findByRole("alert")).toHaveTextContent("Search is not available right now");
    unmount();

    search.mockResolvedValue(found({ partial: true }));
    render(<Harness />);
    await typeInto("pl3");
    expect(await screen.findByText("Some results could not be loaded.")).toBeInTheDocument();
  });
});

describe("opening and closing", () => {
  function renderLauncher(role: "owner" | "editor" = "owner") {
    return render(
      <div>
        <input aria-label="Page field" />
        <CommandMenuLauncher role={role} />
      </div>,
    );
  }

  it("opens from the Search button and closes with Escape, putting focus back on the button", async () => {
    renderLauncher();
    const button = screen.getByRole("button", { name: /Search/ });

    await userEvent.click(button);
    expect(await screen.findByRole("dialog", { name: "Search and commands" })).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(button).toHaveFocus();
  });

  it("opens and closes with Ctrl K, and puts focus back where it was", async () => {
    renderLauncher();
    const field = screen.getByLabelText("Page field");
    field.focus();

    await userEvent.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(field).toHaveFocus();
  });

  it("opens with the Meta (⌘) key too, and the shortcut is not the browser's", async () => {
    renderLauncher();
    const event = new KeyboardEvent("keydown", {
      key: "k",
      metaKey: true,
      cancelable: true,
      bubbles: true,
    });

    await act(async () => {
      document.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(true);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("starts with focus in the search box", async () => {
    renderLauncher();
    await userEvent.click(screen.getByRole("button", { name: /Search/ }));
    expect(await screen.findByRole("combobox", { name: "Search or type a command" })).toHaveFocus();
  });
});
