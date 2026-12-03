import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));

const actions = vi.hoisted(() => ({
  setProductFeaturedAction: vi.fn(),
  setProductStatusAction: vi.fn(),
  updateProductAction: vi.fn(),
  setProductOrderAction: vi.fn(),
}));
vi.mock("@/features/admin/products/actions/productActions", () => actions);

import { ProductsList, REORDER_DISABLED_REASON } from "./ProductsList";
import type { AdminProduct } from "@/features/admin/products/types";
import { DEFAULT_FILTERS } from "@/features/admin/products/utils/productList";

function product(n: number, over: Partial<AdminProduct> = {}): AdminProduct {
  return {
    id: `00000000-0000-4000-8000-00000000000${n}`,
    slug: `product-${n}-10mg`,
    name: `Product ${n}`,
    description: null,
    category: "peptide",
    strength: 10,
    strengthUnit: "mg",
    priceCents: 5000 + n * 100,
    costPerMg: 5,
    isBlend: false,
    featured: false,
    sortOrder: n * 10,
    imageUrl: null,
    status: "active",
    version: n,
    previousSlugs: [],
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    ...over,
  };
}

const PRODUCTS = [
  product(1, { featured: true }),
  product(2),
  product(3, { status: "out_of_stock" }),
  product(4, { status: "archived" }),
];

function renderList(over: Partial<React.ComponentProps<typeof ProductsList>> = {}) {
  return render(
    <ProductsList products={PRODUCTS} filters={DEFAULT_FILTERS} role="owner" {...over} />,
  );
}

function rowOf(name: string): HTMLElement {
  return screen.getByRole("link", { name }).closest("tr") as HTMLElement;
}

function namesInOrder(): string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => /Product \d/.exec(row.textContent ?? "")?.[0] ?? "");
}

beforeEach(() => vi.clearAllMocks());

describe("ProductsList: tabs, filters and the address", () => {
  it("shows counts on the status tabs and links each tab with the other filters kept", () => {
    renderList({ filters: { ...DEFAULT_FILTERS, category: "blend", search: "x" } });

    const tabs = screen.getByRole("navigation", { name: "Product status" });
    expect(within(tabs).getByRole("link", { name: /^All\s*4$/ })).toHaveAttribute(
      "href",
      "/admin/products?category=blend&q=x",
    );
    expect(within(tabs).getByRole("link", { name: /Active\s*2/ })).toHaveAttribute(
      "href",
      "/admin/products?status=active&category=blend&q=x",
    );
    expect(within(tabs).getByRole("link", { name: /Out of stock\s*1/ })).toBeInTheDocument();
    expect(within(tabs).getByRole("link", { name: /Archived\s*1/ })).toBeInTheDocument();
  });

  it("marks the current tab and filters the rows from the address", () => {
    renderList({ filters: { ...DEFAULT_FILTERS, status: "archived" } });

    expect(screen.getByRole("link", { name: /Archived\s*1/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Product 4" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Product 1" })).not.toBeInTheDocument();
  });

  it("writes a changed category and sort to the address without scrolling", async () => {
    const user = userEvent.setup();
    renderList();

    await user.click(screen.getByRole("combobox", { name: "Category" }));
    await user.click(screen.getByRole("option", { name: "Blend" }));
    expect(router.replace).toHaveBeenLastCalledWith("/admin/products?category=blend", {
      scroll: false,
    });

    await user.click(screen.getByRole("combobox", { name: "Sort by" }));
    await user.click(screen.getByRole("option", { name: "Name" }));
    expect(router.replace).toHaveBeenLastCalledWith("/admin/products?sort=name", { scroll: false });
  });

  it("writes the search to the address after a pause in typing, not on every key", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderList();

    await user.type(screen.getByRole("searchbox", { name: /Search/ }), "bpc");
    expect(router.replace).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/admin/products?q=bpc", { scroll: false });
    vi.useRealTimers();
  });

  it("shows 'No products match' with a way to clear, and 'No products yet' with Add product", () => {
    const { unmount } = renderList({ filters: { ...DEFAULT_FILTERS, search: "zzz" } });
    expect(screen.getByText("No products match")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/admin/products",
    );
    unmount();

    renderList({ products: [] });
    expect(screen.getByText("No products yet")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Add product" }).length).toBeGreaterThan(0);
  });
});

describe("ProductsList: rows", () => {
  it("makes the name a real link to the product, with a muted address, price and a status badge", () => {
    renderList();

    const row = rowOf("Product 2");
    expect(within(row).getByRole("link", { name: "Product 2" })).toHaveAttribute(
      "href",
      "/admin/products/00000000-0000-4000-8000-000000000002",
    );
    expect(within(row).getByText("product-2-10mg")).toBeInTheDocument();
    expect(within(row).getByText("Active")).toBeInTheDocument();
    expect(within(rowOf("Product 4")).getByText("Archived")).toBeInTheDocument();
    expect(rowOf("Product 4").className).toContain("text-ink-500");
  });

  it("keeps the home-page line as an info alert with the same wording", () => {
    renderList();
    expect(screen.getByText(/The home page shows:/)).toHaveTextContent(
      "The home page shows: Product 1 (the first three featured active products, in display order).",
    );
  });

  it("offers Lab reports to the Owner only, and Restore instead of Archive on archived rows", async () => {
    const user = userEvent.setup();
    const { unmount } = renderList({ role: "owner" });
    await user.click(screen.getByRole("button", { name: "Actions for Product 4" }));
    expect(screen.getByRole("menuitem", { name: "Lab reports" })).toHaveAttribute(
      "href",
      "/admin/lab-reports/00000000-0000-4000-8000-000000000004",
    );
    expect(screen.getByRole("menuitem", { name: "Restore" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Archive" })).not.toBeInTheDocument();
    unmount();

    renderList({ role: "editor" });
    await user.click(screen.getByRole("button", { name: "Actions for Product 2" }));
    expect(screen.queryByRole("menuitem", { name: "Lab reports" })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Archive" })).toBeInTheDocument();
  });
});

describe("ProductsList: featured, archive and restore", () => {
  it("features at once, says so only after the server confirms, and Undo goes back with the new version", async () => {
    const user = userEvent.setup();
    let confirm: (value: unknown) => void = () => undefined;
    actions.setProductFeaturedAction
      .mockImplementationOnce(() => new Promise((resolve) => (confirm = resolve)))
      .mockResolvedValueOnce({ success: true, message: "x", product: product(2, { version: 9 }) });
    renderList();

    const star = within(rowOf("Product 2")).getByRole("button", {
      name: /Mark Product 2 as featured/,
    });
    await user.click(star);

    // The star shows the new state straight away, the toast waits for the server.
    expect(
      within(rowOf("Product 2")).getByRole("button", { name: /Remove Product 2 from featured/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(notify.success).not.toHaveBeenCalled();
    expect(actions.setProductFeaturedAction).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000002",
      2,
      true,
    );

    await act(async () =>
      confirm({ success: true, message: "x", product: product(2, { featured: true, version: 8 }) }),
    );
    expect(notify.success).toHaveBeenCalledWith(
      "Product 2 is now featured.",
      expect.objectContaining({ action: expect.objectContaining({ label: "Undo" }) }),
    );

    const undo = notify.success.mock.calls[0]?.[1].action.onClick as () => void;
    await act(async () => undo());
    // Undo runs the reverse through the same path, with the version the first save produced.
    expect(actions.setProductFeaturedAction).toHaveBeenLastCalledWith(
      "00000000-0000-4000-8000-000000000002",
      8,
      false,
    );
  });

  it("puts the star back and shows an error toast when the server refuses", async () => {
    const user = userEvent.setup();
    actions.setProductFeaturedAction.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This product changed since you opened it. Reload.",
    });
    renderList();

    await user.click(
      within(rowOf("Product 2")).getByRole("button", { name: /Mark Product 2 as featured/ }),
    );

    await waitFor(() => expect(notify.error).toHaveBeenCalled());
    expect(
      within(rowOf("Product 2")).getByRole("button", { name: /Mark Product 2 as featured/ }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(notify.success).not.toHaveBeenCalled();
    expect(router.refresh).toHaveBeenCalled();
  });

  it("archives with no confirm step, then Undo restores it", async () => {
    const user = userEvent.setup();
    actions.setProductStatusAction
      .mockResolvedValueOnce({
        success: true,
        message: "x",
        product: product(2, { status: "archived", version: 7 }),
      })
      .mockResolvedValueOnce({ success: true, message: "x", product: product(2, { version: 8 }) });
    renderList();

    await user.click(screen.getByRole("button", { name: "Actions for Product 2" }));
    await user.click(screen.getByRole("menuitem", { name: "Archive" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(notify.success).toHaveBeenCalledWith("Archived Product 2.", expect.anything()),
    );
    expect(actions.setProductStatusAction).toHaveBeenCalledWith(expect.any(String), 2, "archived");
    expect(within(rowOf("Product 2")).getByText("Archived")).toBeInTheDocument();

    await act(async () => (notify.success.mock.calls[0]?.[1].action.onClick as () => void)());
    expect(actions.setProductStatusAction).toHaveBeenLastCalledWith(
      expect.any(String),
      7,
      "active",
    );
  });

  it("undoes archiving an out-of-stock product back to out of stock, not to active", async () => {
    const user = userEvent.setup();
    actions.setProductStatusAction.mockResolvedValueOnce({
      success: true,
      message: "x",
      product: product(3, { status: "archived", version: 6 }),
    });
    actions.updateProductAction.mockResolvedValueOnce({
      success: true,
      message: "x",
      product: product(3, { status: "out_of_stock", version: 7 }),
    });
    renderList();

    await user.click(screen.getByRole("button", { name: "Actions for Product 3" }));
    await user.click(screen.getByRole("menuitem", { name: "Archive" }));
    await waitFor(() => expect(notify.success).toHaveBeenCalled());
    await act(async () => (notify.success.mock.calls[0]?.[1].action.onClick as () => void)());

    expect(actions.updateProductAction).toHaveBeenCalledWith(expect.any(String), 6, {
      status: "out_of_stock",
    });
  });

  it("restores an archived product with an Undo, and only that row shows a spinner", async () => {
    const user = userEvent.setup();
    let confirm: (value: unknown) => void = () => undefined;
    actions.setProductStatusAction.mockImplementationOnce(
      () => new Promise((resolve) => (confirm = resolve)),
    );
    renderList();

    await user.click(screen.getByRole("button", { name: "Actions for Product 4" }));
    await user.click(screen.getByRole("menuitem", { name: "Restore" }));

    expect(
      within(rowOf("Product 4")).getByRole("status", { name: "Saving Product 4" }),
    ).toBeInTheDocument();
    // Every other row stays usable.
    expect(screen.getByRole("button", { name: "Actions for Product 2" })).toBeEnabled();
    expect(
      within(rowOf("Product 2")).getByRole("button", { name: /Mark Product 2 as featured/ }),
    ).toBeEnabled();

    await act(async () =>
      confirm({ success: true, message: "x", product: product(4, { version: 9 }) }),
    );
    expect(notify.success).toHaveBeenCalledWith("Restored Product 4.", expect.anything());
  });
});

describe("ProductsList: reorder", () => {
  it("is offered on the plain list and switches to reorder mode with handles and positions", async () => {
    const user = userEvent.setup();
    renderList();

    await user.click(screen.getByRole("button", { name: "Reorder" }));

    expect(screen.getByRole("button", { name: "Reorder Product 1" })).toBeInTheDocument();
    expect(screen.getByLabelText("Position 1 of 4")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save order" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    // The row links are off, so dragging never opens a product.
    expect(screen.queryByRole("link", { name: "Product 1" })).not.toBeInTheDocument();
  });

  it.each([
    ["a status tab", { status: "active" as const }],
    ["a search", { search: "p" }],
    ["a category", { category: "blend" as const }],
    ["another sort", { sort: "name" as const }],
  ])("is disabled, with the reason, when there is %s", async (_name, filter) => {
    const user = userEvent.setup();
    renderList({ filters: { ...DEFAULT_FILTERS, ...filter } });

    expect(screen.getByRole("button", { name: "Reorder" })).toBeDisabled();
    await user.tab();
    const hint = screen.getByRole("button", { name: "Reorder" }).parentElement as HTMLElement;
    hint.focus();
    expect(await screen.findAllByText(REORDER_DISABLED_REASON)).not.toHaveLength(0);
  });

  it("moves a product to the top or bottom from its menu, and nothing is saved until Save order", async () => {
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole("button", { name: "Reorder" }));

    await user.click(screen.getByRole("button", { name: "Actions for Product 3" }));
    await user.click(screen.getByRole("menuitem", { name: "Move to top" }));
    expect(namesInOrder().slice(0, 2)).toEqual(["Product 3", "Product 1"]);

    await user.click(screen.getByRole("button", { name: "Actions for Product 1" }));
    await user.click(screen.getByRole("menuitem", { name: "Move to bottom" }));
    expect(namesInOrder()).toEqual(["Product 3", "Product 2", "Product 4", "Product 1"]);
    expect(actions.setProductOrderAction).not.toHaveBeenCalled();
    expect(screen.getByText("Unsaved order")).toBeInTheDocument();
  });

  it("saves the whole order, says so after the server confirms, and leaves reorder mode", async () => {
    const user = userEvent.setup();
    let confirm: (value: unknown) => void = () => undefined;
    actions.setProductOrderAction.mockImplementation(
      () => new Promise((resolve) => (confirm = resolve)),
    );
    renderList();
    await user.click(screen.getByRole("button", { name: "Reorder" }));
    await user.click(screen.getByRole("button", { name: "Actions for Product 4" }));
    await user.click(screen.getByRole("menuitem", { name: "Move to top" }));

    await user.click(screen.getByRole("button", { name: "Save order" }));
    expect(actions.setProductOrderAction).toHaveBeenCalledWith(
      [4, 1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${n}`),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();

    await act(async () => confirm({ success: true, message: "Order saved." }));
    expect(notify.success).toHaveBeenCalledWith("Order saved.");
    expect(router.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Save order" })).not.toBeInTheDocument();
  });

  it("keeps reorder mode and the person's order, with the error, when saving fails", async () => {
    const user = userEvent.setup();
    actions.setProductOrderAction.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This product changed since you opened it. Reload.",
    });
    renderList();
    await user.click(screen.getByRole("button", { name: "Reorder" }));
    await user.click(screen.getByRole("button", { name: "Actions for Product 4" }));
    await user.click(screen.getByRole("menuitem", { name: "Move to top" }));
    await user.click(screen.getByRole("button", { name: "Save order" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("changed since you opened it");
    expect(namesInOrder()[0]).toBe("Product 4");
    expect(screen.getByRole("button", { name: "Save order" })).toBeEnabled();
    expect(notify.error).toHaveBeenCalled();
    expect(notify.success).not.toHaveBeenCalled();
  });

  it("offers Reload the list when the list changed meanwhile", async () => {
    const user = userEvent.setup();
    actions.setProductOrderAction.mockResolvedValue({
      success: false,
      code: "LIST_CHANGED",
      message: "The product list changed while you were reordering. Reload.",
    });
    renderList();
    await user.click(screen.getByRole("button", { name: "Reorder" }));
    await user.click(screen.getByRole("button", { name: "Actions for Product 2" }));
    await user.click(screen.getByRole("menuitem", { name: "Move to bottom" }));
    await user.click(screen.getByRole("button", { name: "Save order" }));

    await user.click(await screen.findByRole("button", { name: "Reload the list" }));
    expect(router.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Save order" })).not.toBeInTheDocument();
  });

  it("Cancel drops the new order without saving", async () => {
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole("button", { name: "Reorder" }));
    await user.click(screen.getByRole("button", { name: "Actions for Product 4" }));
    await user.click(screen.getByRole("menuitem", { name: "Move to top" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(actions.setProductOrderAction).not.toHaveBeenCalled();
    expect(namesInOrder()).toEqual(["Product 1", "Product 2", "Product 3", "Product 4"]);
  });

  it("warns before leaving with an unsaved order, and not when nothing moved", async () => {
    const user = userEvent.setup();
    const leaves = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    renderList();
    await user.click(screen.getByRole("button", { name: "Reorder" }));
    expect(leaves()).toBe(false);

    await user.click(screen.getByRole("button", { name: "Actions for Product 4" }));
    await user.click(screen.getByRole("menuitem", { name: "Move to top" }));
    expect(leaves()).toBe(true);

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(leaves()).toBe(false);
  });
});

describe("ProductsList: reordering by keyboard", () => {
  // jsdom has no layout, so give each table row a position the way a browser would.
  const original = HTMLElement.prototype.getBoundingClientRect;
  beforeEach(() => {
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      if (this.tagName === "TR") {
        const index = Array.from(this.parentElement?.children ?? []).indexOf(this);
        const top = index * 52;
        return {
          x: 0,
          y: top,
          top,
          bottom: top + 52,
          left: 0,
          right: 800,
          width: 800,
          height: 52,
          toJSON() {},
        };
      }
      return original.call(this);
    };
  });
  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = original;
  });

  async function startReorder() {
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole("button", { name: "Reorder" }));
    return user;
  }

  it("gives the handle a name and instructions for screen readers", async () => {
    await startReorder();
    const handle = screen.getByRole("button", { name: "Reorder Product 2" });
    expect(handle).toHaveAttribute("aria-roledescription", "sortable");
    expect(
      document.getElementById(handle.getAttribute("aria-describedby") ?? ""),
    ).toHaveTextContent(/Space or Enter.*arrow keys.*Escape/);
  });

  it("picks up with Space, moves with the arrows, drops with Space, and announces each step", async () => {
    const user = await startReorder();
    screen.getByRole("button", { name: "Reorder Product 1" }).focus();

    await user.keyboard(" ");
    expect(document.body).toHaveTextContent("Picked up Product 1. Position 1 of 4.");

    await user.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(document.body).toHaveTextContent("Product 1 is now at position 2 of 4."),
    );

    await user.keyboard(" ");
    await waitFor(() => expect(namesInOrder().slice(0, 2)).toEqual(["Product 2", "Product 1"]));
    expect(document.body).toHaveTextContent("Product 1 dropped at position 2 of 4.");
    expect(screen.getByRole("button", { name: "Save order" })).toBeEnabled();
  });

  it("picks up with Enter too, and Escape cancels and leaves the order alone", async () => {
    const user = await startReorder();
    screen.getByRole("button", { name: "Reorder Product 1" }).focus();

    await user.keyboard("{Enter}");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(document.body).toHaveTextContent("Reordering cancelled."));
    expect(namesInOrder()).toEqual(["Product 1", "Product 2", "Product 3", "Product 4"]);
    expect(screen.getByRole("button", { name: "Save order" })).toBeDisabled();
  });
});
