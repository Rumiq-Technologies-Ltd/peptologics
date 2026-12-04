import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));

const actions = vi.hoisted(() => ({
  saveCustomerNotesAction: vi.fn(),
  saveCustomerTagsAction: vi.fn(),
  exportCustomersAction: vi.fn(),
  eraseCustomerAction: vi.fn(),
  recalculateCustomerAction: vi.fn(),
}));
vi.mock("@/features/admin/customers/actions/customerActions", () => actions);

import { CustomerNotes } from "@/features/admin/customers/components/CustomerNotes";
import {
  CustomerDangerZone,
  CustomerHeaderMenu,
  ERASED_MESSAGE,
} from "@/features/admin/customers/components/CustomerOwnerTools";
import { CustomerTags } from "@/features/admin/customers/components/CustomerTags";
import { ExportCustomersButton } from "@/features/admin/customers/components/ExportCustomersButton";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => vi.clearAllMocks());

describe("CustomerNotes", () => {
  it("says staff only, counts characters and keeps Save off until the text changes", async () => {
    render(<CustomerNotes customerId={ID} version={3} notes="Existing note" />);

    expect(screen.getByText(/never shown to the customer/)).toBeInTheDocument();
    expect(screen.getByText("13 / 2000")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save note" });
    expect(save).toBeDisabled();

    await userEvent.type(screen.getByLabelText("Note"), "!");
    expect(save).toBeEnabled();
  });

  it("saves with the customer's version, confirms and refreshes", async () => {
    actions.saveCustomerNotesAction.mockResolvedValue({ success: true, message: "Note saved." });
    render(<CustomerNotes customerId={ID} version={3} notes={null} />);

    await userEvent.type(screen.getByLabelText("Note"), "Call back");
    await userEvent.click(screen.getByRole("button", { name: "Save note" }));

    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Note saved."));
    expect(actions.saveCustomerNotesAction).toHaveBeenCalledWith(ID, 3, "Call back");
    expect(refresh).toHaveBeenCalled();
  });

  it("shows a refusal as an error toast without refreshing", async () => {
    actions.saveCustomerNotesAction.mockResolvedValue({
      success: false,
      code: "VALIDATION_FAILED",
      message: "Keep the note under 2000 characters.",
    });
    render(<CustomerNotes customerId={ID} version={0} notes={null} />);

    await userEvent.type(screen.getByLabelText("Note"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save note" }));

    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith("Keep the note under 2000 characters."),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("warns on leaving only while the note has unsaved changes", async () => {
    const leave = (): boolean => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    render(<CustomerNotes customerId={ID} version={1} notes="Existing" />);

    expect(leave()).toBe(false);
    await userEvent.type(screen.getByLabelText("Note"), "!");
    expect(leave()).toBe(true);
    expect(screen.getByText("Unsaved")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Note"), "{Backspace}");
    expect(leave()).toBe(false);
  });
});

describe("CustomerTags", () => {
  it("adds a cleaned tag to the existing ones and saves at once", async () => {
    actions.saveCustomerTagsAction.mockResolvedValue({ success: true, message: "Tags saved." });
    render(<CustomerTags customerId={ID} version={1} tags={["repeat"]} />);

    await userEvent.type(screen.getByLabelText("Add a tag"), "  VIP ");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(actions.saveCustomerTagsAction).toHaveBeenCalledWith(ID, 1, ["repeat", "vip"]),
    );
    expect(refresh).toHaveBeenCalled();
    expect(notify.success).toHaveBeenCalledWith("Tags saved.");
  });

  it("removes a tag", async () => {
    actions.saveCustomerTagsAction.mockResolvedValue({ success: true, message: "Tags saved." });
    render(<CustomerTags customerId={ID} version={1} tags={["repeat", "vip"]} />);

    await userEvent.click(screen.getByRole("button", { name: "Remove the tag repeat" }));

    await waitFor(() =>
      expect(actions.saveCustomerTagsAction).toHaveBeenCalledWith(ID, 1, ["vip"]),
    );
  });

  it("refuses a duplicate or an invalid tag without calling the server", async () => {
    render(<CustomerTags customerId={ID} version={1} tags={["repeat"]} />);

    await userEvent.type(screen.getByLabelText("Add a tag"), "repeat");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("That tag is already on this customer.")).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Add a tag"));
    await userEvent.type(screen.getByLabelText("Add a tag"), "<b>");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText(/Use letters, numbers/)).toBeInTheDocument();
    expect(actions.saveCustomerTagsAction).not.toHaveBeenCalled();
  });

  it("stops adding at the tag limit", () => {
    const full = Array.from({ length: 10 }, (_, i) => `t${i}`);
    render(<CustomerTags customerId={ID} version={1} tags={full} />);

    expect(screen.getByLabelText("Add a tag")).toBeDisabled();
  });
});

describe("ExportCustomersButton", () => {
  const FILTER = { q: "ada", sort: "last" };

  it("asks first, naming what leaves the site, and exports nothing on cancel", async () => {
    render(<ExportCustomersButton filter={FILTER} count={4} />);

    await userEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    const dialog = screen.getByRole("dialog", { name: "Export 4 customers?" });
    expect(dialog).toHaveTextContent("a copy of personal data");
    expect(dialog).toHaveTextContent("only");

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(actions.exportCustomersAction).not.toHaveBeenCalled();
  });

  it("sends the list's filter once confirmed and downloads the file", async () => {
    const createObjectURL = vi.fn(() => "blob:x");
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    actions.exportCustomersAction.mockResolvedValue({
      success: true,
      message: "Exported 4 customers.",
      csv: { text: "a,b", filename: "customers-2026-12-02.csv", count: 4 },
    });
    render(<ExportCustomersButton filter={FILTER} count={4} />);

    await userEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    await userEvent.click(screen.getByRole("button", { name: "Download CSV" }));

    await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
    expect(actions.exportCustomersAction).toHaveBeenCalledWith(FILTER);
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Exported 4 customers."));
  });

  it("has nothing to export from an empty list", () => {
    render(<ExportCustomersButton filter={FILTER} count={0} />);

    expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
  });
});

describe("CustomerHeaderMenu", () => {
  it("offers Recalculate totals, then toasts and refreshes once the server confirms", async () => {
    actions.recalculateCustomerAction.mockResolvedValue({
      success: true,
      message: "Totals recalculated.",
    });
    render(<CustomerHeaderMenu customerId={ID} />);

    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Recalculate totals" }));

    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Totals recalculated."));
    expect(actions.recalculateCustomerAction).toHaveBeenCalledWith(ID);
    expect(refresh).toHaveBeenCalled();
  });

  it("shows an error toast and does not refresh when it fails", async () => {
    actions.recalculateCustomerAction.mockResolvedValue({
      success: false,
      code: "ERROR",
      message: "Could not recalculate.",
    });
    render(<CustomerHeaderMenu customerId={ID} />);

    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Recalculate totals" }));

    await waitFor(() => expect(notify.error).toHaveBeenCalledWith("Could not recalculate."));
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("CustomerDangerZone", () => {
  function renderZone() {
    return render(
      <CustomerDangerZone
        customerId={ID}
        customerName="Zed Madeup"
        customerEmail="zed@example.com"
        orderCount={3}
      />,
    );
  }

  async function openDialog(): Promise<HTMLElement> {
    await userEvent.click(screen.getByRole("button", { name: "Erase personal data…" }));
    return screen.findByRole("dialog", { name: "Erase Zed Madeup?" });
  }

  it("is a red-bordered card titled Danger zone, with the red button", () => {
    renderZone();

    const zone = screen.getByRole("region", { name: "Danger zone" });
    expect(zone.className).toContain("border-danger");
    expect(screen.getByRole("button", { name: "Erase personal data…" }).className).toMatch(
      /bg-destructive/,
    );
  });

  it("names the customer, says it cannot be undone and carries the inbox and backup warnings", async () => {
    renderZone();
    const dialog = await openDialog();

    expect(dialog).toHaveTextContent("This cannot be undone");
    expect(dialog).toHaveTextContent("zed@example.com");
    expect(dialog).toHaveTextContent("3 orders");
    expect(dialog).toHaveTextContent("Staff notes on those orders are kept: check them");
    expect(dialog).toHaveTextContent("Also delete their emails from the company inbox.");
    expect(dialog).toHaveTextContent("Database backups keep data for up to 35 days.");
    expect(actions.eraseCustomerAction).not.toHaveBeenCalled();
  });

  it("keeps the red button disabled until the exact email is typed", async () => {
    renderZone();
    const dialog = await openDialog();
    const confirm = within(dialog).getByRole("button", { name: "Erase permanently" });
    expect(confirm).toBeDisabled();

    const field = within(dialog).getByLabelText(/Type/);
    await userEvent.type(field, "zed@example.co");
    expect(confirm).toBeDisabled();

    await userEvent.type(field, "m");
    expect(confirm).toBeEnabled();
    expect(actions.eraseCustomerAction).not.toHaveBeenCalled();
  });

  it("erases only after that, toasts 'Personal data erased.' and returns to the list", async () => {
    actions.eraseCustomerAction.mockResolvedValue({
      success: true,
      message: "Erased.",
      erasedOrders: 3,
    });
    renderZone();
    const dialog = await openDialog();

    await userEvent.type(within(dialog).getByLabelText(/Type/), "zed@example.com");
    await userEvent.click(within(dialog).getByRole("button", { name: "Erase permanently" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/customers"));
    expect(actions.eraseCustomerAction).toHaveBeenCalledWith(ID);
    expect(notify.success).toHaveBeenCalledWith(ERASED_MESSAGE);
    expect(ERASED_MESSAGE).toBe("Personal data erased.");
  });

  it("stays on the page and says why when the erase fails", async () => {
    actions.eraseCustomerAction.mockResolvedValue({
      success: false,
      code: "ERROR",
      message: "The erase did not finish.",
    });
    renderZone();
    const dialog = await openDialog();

    await userEvent.type(within(dialog).getByLabelText(/Type/), "zed@example.com");
    await userEvent.click(within(dialog).getByRole("button", { name: "Erase permanently" }));

    await waitFor(() => expect(notify.error).toHaveBeenCalledWith("The erase did not finish."));
    expect(push).not.toHaveBeenCalled();
    expect(notify.success).not.toHaveBeenCalled();
  });
});
