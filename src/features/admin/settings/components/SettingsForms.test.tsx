import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const actions = vi.hoisted(() => ({
  saveSettingsAction: vi.fn(),
  sendTestEmailAction: vi.fn(),
  previewComplianceChangeAction: vi.fn(),
}));
vi.mock("@/features/admin/settings/actions/settingsActions", () => actions);
const notify = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@/features/admin/utils/notify", () => ({ notify }));

import { ComplianceForm } from "@/features/admin/settings/components/ComplianceForm";
import { PauseForm } from "@/features/admin/settings/components/PauseForm";
import { RecipientsForm } from "@/features/admin/settings/components/RecipientsForm";
import { StoreDetailsForm } from "@/features/admin/settings/components/StoreDetailsForm";
import type { GroupEdit } from "@/features/admin/settings/types";
import { SETTINGS_DEFINITIONS, type SettingsGroupId } from "@/features/settings/constants/registry";

function edit<G extends SettingsGroupId>(
  id: G,
  overrides: Partial<GroupEdit<G>> = {},
): GroupEdit<G> {
  return {
    id,
    content: SETTINGS_DEFINITIONS[id].defaults,
    version: 0,
    isDefault: true,
    unreadable: false,
    updatedAt: null,
    ...overrides,
  };
}

beforeEach(() => vi.clearAllMocks());

describe("StoreDetailsForm", () => {
  it("starts empty and says an empty field shows nothing", () => {
    render(<StoreDetailsForm group={edit("store")} fallbackEmail={null} />);

    expect(screen.getByLabelText("Phone number (optional)")).toHaveValue("");
    expect(screen.getByLabelText("Business address (optional)")).toHaveValue("");
    expect(screen.getByText(/Anything left empty is simply not shown/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing saved yet/)).toBeInTheDocument();
  });

  it("shows the address in use as placeholder and hint when nothing is saved, and saves nothing new", async () => {
    const user = userEvent.setup();
    render(<StoreDetailsForm group={edit("store")} fallbackEmail="hello@example.com" />);

    const field = screen.getByLabelText("Contact email shown on the site");
    expect(field).toHaveValue("");
    expect(field).toHaveAttribute("placeholder", "hello@example.com");
    expect(screen.getByText(/Currently used on the site: hello@example\.com\./)).toBeVisible();

    actions.saveSettingsAction.mockResolvedValue({ success: false, message: "x", code: "ERROR" });
    await user.type(screen.getByLabelText("Phone number (optional)"), "555 0100");
    await user.click(screen.getByRole("button", { name: "Save store details" }));
    expect(actions.saveSettingsAction.mock.calls[0]?.[2]).toMatchObject({ contact_email: "" });
  });

  it("shows the saved address as the one in use", () => {
    render(
      <StoreDetailsForm
        group={edit("store", { content: { contact_email: "saved@example.com" } as never })}
        fallbackEmail="hello@example.com"
      />,
    );

    expect(screen.getByText(/Currently used on the site: saved@example\.com\./)).toBeVisible();
  });

  it("explains each problem beside its field and sends nothing", async () => {
    const user = userEvent.setup();
    render(<StoreDetailsForm group={edit("store")} fallbackEmail={null} />);

    await user.type(screen.getByLabelText("Contact email shown on the site"), "nope");
    await user.type(screen.getByLabelText("Phone number (optional)"), "call me");
    await user.type(
      screen.getByLabelText("Business address (optional)"),
      "1{Enter}2{Enter}3{Enter}4{Enter}5",
    );
    await user.click(screen.getByRole("button", { name: "Save store details" }));

    expect(
      await screen.findByText("Enter a valid email address, or leave it empty."),
    ).toBeInTheDocument();
    expect(screen.getByText("Use digits, spaces, + - and ( ) only.")).toBeInTheDocument();
    expect(screen.getByText("The address can have at most 4 lines.")).toBeInTheDocument();
    expect(screen.getByLabelText("Phone number (optional)")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(actions.saveSettingsAction).not.toHaveBeenCalled();
  });

  it("saves, shows the success message and the new version", async () => {
    const saved = edit("store", {
      content: { contact_email: "", phone: "+1 555 0100", address: "", reply_time_note: "" },
      version: 1,
      isDefault: false,
      updatedAt: "2026-12-10T12:00:00.000Z",
    });
    actions.saveSettingsAction.mockResolvedValue({
      success: true,
      message: "Saved. The site follows within about a minute.",
      group: saved,
    });
    const user = userEvent.setup();
    render(<StoreDetailsForm group={edit("store")} fallbackEmail={null} />);

    await user.type(screen.getByLabelText("Phone number (optional)"), "+1 555 0100");
    await user.click(screen.getByRole("button", { name: "Save store details" }));

    await waitFor(() =>
      expect(notify.success).toHaveBeenCalledWith("Saved. The site follows within about a minute."),
    );
    expect(actions.saveSettingsAction).toHaveBeenCalledWith(
      "store",
      0,
      expect.objectContaining({ phone: "+1 555 0100" }),
      false,
    );
    expect(screen.getByText(/Last saved/)).toBeInTheDocument();
    // Saved: the bar goes away and leaving no longer warns.
    expect(screen.queryByRole("region", { name: "Unsaved changes" })).not.toBeInTheDocument();
  });

  it("shows the save bar only after a real change, warns on leaving only then, and Discard puts the values back", async () => {
    const leave = (): boolean => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const user = userEvent.setup();
    render(<StoreDetailsForm group={edit("store")} fallbackEmail={null} />);

    expect(screen.queryByRole("region", { name: "Unsaved changes" })).not.toBeInTheDocument();
    expect(leave()).toBe(false);

    const phone = screen.getByLabelText("Phone number (optional)");
    await user.type(phone, "5");
    expect(screen.getByRole("region", { name: "Unsaved changes" })).toBeInTheDocument();
    expect(leave()).toBe(true);

    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(phone).toHaveValue("");
    expect(leave()).toBe(false);
  });

  it("keeps what was typed and shows an error toast when the save is refused", async () => {
    actions.saveSettingsAction.mockResolvedValue({
      success: false,
      code: "ERROR",
      message: "We could not save this. Please try again.",
    });
    const user = userEvent.setup();
    render(<StoreDetailsForm group={edit("store")} fallbackEmail={null} />);

    await user.type(screen.getByLabelText("Phone number (optional)"), "555 0100");
    await user.click(screen.getByRole("button", { name: "Save store details" }));

    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith("We could not save this. Please try again."),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Phone number (optional)")).toHaveValue("555 0100");
  });

  it("shows the conflict message with a reload button", async () => {
    actions.saveSettingsAction.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "These settings changed since you opened them. Reload.",
    });
    const user = userEvent.setup();
    render(<StoreDetailsForm group={edit("store")} fallbackEmail={null} />);

    await user.type(screen.getByLabelText("Phone number (optional)"), "555 0100");
    await user.click(screen.getByRole("button", { name: "Save store details" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("changed since you opened them");
    await user.click(screen.getByRole("button", { name: "Reload the latest version" }));
    expect(refresh).toHaveBeenCalled();
  });
});

describe("RecipientsForm", () => {
  const SENT = { status: "sent", message: "Test email accepted for sending to this address." };

  it("cannot be saved before a test email, and says why", async () => {
    const user = userEvent.setup();
    render(
      <RecipientsForm
        group={edit("recipients")}
        fallbackRecipients={["env@peptologics.com"]}
        emailOn
      />,
    );

    expect(screen.getByText(/env@peptologics.com/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Addresses, one per line"), "a@peptologics.com");

    expect(screen.getByRole("button", { name: "Save recipients" })).toBeDisabled();
    expect(
      screen.getByText(/can only be saved after SES accepted a test email/),
    ).toBeInTheDocument();
  });

  it("shows the rule as two steps: 1 Send a test, 2 Save, with the state of each", async () => {
    actions.sendTestEmailAction.mockResolvedValue(SENT);
    const user = userEvent.setup();
    render(<RecipientsForm group={edit("recipients")} fallbackRecipients={[]} emailOn />);

    const steps = within(screen.getByRole("list", { name: "How to change the recipients" }));
    expect(steps.getAllByRole("listitem")).toHaveLength(2);
    expect(steps.getByText("Send a test")).toBeInTheDocument();
    expect(steps.getByText("Not sent yet for this list.")).toBeInTheDocument();
    expect(steps.getByText(/This is the saved list/)).toBeInTheDocument();

    await user.type(screen.getByLabelText("Addresses, one per line"), "a@peptologics.com");
    expect(steps.getByText(/Unlocks after a test email/)).toBeInTheDocument();
    await user.click(steps.getByRole("button", { name: "Send test email" }));

    expect(await steps.findByText(SENT.message)).toBeInTheDocument();
    expect(steps.getByText(/The test was accepted\. You can save this list\./)).toBeInTheDocument();
    expect(steps.getByRole("button", { name: "Save recipients" })).toBeEnabled();
  });

  it("checks the list before sending a test", async () => {
    const user = userEvent.setup();
    render(<RecipientsForm group={edit("recipients")} fallbackRecipients={[]} emailOn />);

    await user.type(screen.getByLabelText("Addresses, one per line"), "not-an-address");
    await user.click(screen.getByRole("button", { name: "Send test email" }));

    expect(
      await screen.findByText("Enter valid email addresses, one per line."),
    ).toBeInTheDocument();
    expect(actions.sendTestEmailAction).not.toHaveBeenCalled();
  });

  it("enables saving after a successful test, confirms with the list shown, then saves", async () => {
    actions.sendTestEmailAction.mockResolvedValue(SENT);
    actions.saveSettingsAction.mockResolvedValue({
      success: true,
      message: "Saved. The site follows within about a minute.",
      group: edit("recipients", {
        content: { addresses: ["a@peptologics.com"] },
        version: 1,
        isDefault: false,
      }),
    });
    const user = userEvent.setup();
    render(<RecipientsForm group={edit("recipients")} fallbackRecipients={[]} emailOn />);

    await user.type(screen.getByLabelText("Addresses, one per line"), "a@peptologics.com");
    await user.click(screen.getByRole("button", { name: "Send test email" }));
    expect(await screen.findByText(SENT.message)).toBeInTheDocument();
    expect(actions.sendTestEmailAction).toHaveBeenCalledWith({ addresses: ["a@peptologics.com"] });

    await user.click(screen.getByRole("button", { name: "Save recipients" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Change who receives inquiries?")).toBeInTheDocument();
    expect(within(dialog).getByText("a@peptologics.com")).toBeInTheDocument();
    expect(actions.saveSettingsAction).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Save recipients" }));
    await waitFor(() =>
      expect(actions.saveSettingsAction).toHaveBeenCalledWith(
        "recipients",
        0,
        { addresses: ["a@peptologics.com"] },
        true,
      ),
    );
    await waitFor(() =>
      expect(notify.success).toHaveBeenCalledWith("Saved. The site follows within about a minute."),
    );
  });

  it("asks for a new test as soon as the list is edited after a successful one", async () => {
    actions.sendTestEmailAction.mockResolvedValue(SENT);
    const user = userEvent.setup();
    render(<RecipientsForm group={edit("recipients")} fallbackRecipients={[]} emailOn />);

    const field = screen.getByLabelText("Addresses, one per line");
    await user.type(field, "a@peptologics.com");
    await user.click(screen.getByRole("button", { name: "Send test email" }));
    await screen.findByText(SENT.message);
    expect(screen.getByRole("button", { name: "Save recipients" })).toBeEnabled();

    await user.type(field, "{Enter}b@peptologics.com");
    expect(screen.getByRole("button", { name: "Save recipients" })).toBeDisabled();
  });

  it("disables Send test email, with the reason, on a site where email is off", () => {
    render(<RecipientsForm group={edit("recipients")} fallbackRecipients={[]} emailOn={false} />);

    const send = screen.getByRole("button", { name: "Send test email" });
    expect(send).toBeDisabled();
    expect(send).toHaveAccessibleDescription(
      /Email is off on this site, so a test email cannot be sent here/,
    );
    expect(screen.getByRole("button", { name: "Save recipients" })).toBeDisabled();
  });

  it("keeps Send test email on where email is on", () => {
    render(<RecipientsForm group={edit("recipients")} fallbackRecipients={[]} emailOn />);
    expect(screen.getByRole("button", { name: "Send test email" })).toBeEnabled();
  });

  it("shows the reason when a test cannot be sent, and stays unsaveable", async () => {
    actions.sendTestEmailAction.mockResolvedValue({
      status: "email_off",
      message: "Email is off on this site, so a test email cannot be sent here. Nothing was saved.",
    });
    const user = userEvent.setup();
    render(<RecipientsForm group={edit("recipients")} fallbackRecipients={[]} emailOn={false} />);

    await user.type(screen.getByLabelText("Addresses, one per line"), "a@peptologics.com");
    await user.click(screen.getByRole("button", { name: "Send test email" }));

    expect((await screen.findAllByText(/Email is off on this site/)).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Save recipients" })).toBeDisabled();
  });
});

describe("PauseForm", () => {
  const input = (message: string) => ({ enabled: true, message, ends_at: "" });

  it("requires a message when switched on", async () => {
    const user = userEvent.setup();
    render(<PauseForm group={edit("pause")} />);

    await user.click(screen.getByRole("switch", { name: "Pause inquiries" }));
    await user.click(screen.getByRole("button", { name: "Save and pause inquiries" }));

    expect(
      await screen.findByText("Write the message visitors will see while inquiries are paused."),
    ).toBeInTheDocument();
    expect(actions.saveSettingsAction).not.toHaveBeenCalled();
  });

  it("confirms before turning the pause on, and saves with the confirm", async () => {
    actions.saveSettingsAction.mockResolvedValue({
      success: true,
      message: "Saved. The site follows within about a minute.",
      group: edit("pause", { content: input("Back on 5 January."), version: 1, isDefault: false }),
    });
    const user = userEvent.setup();
    render(<PauseForm group={edit("pause")} />);

    await user.click(screen.getByRole("switch", { name: "Pause inquiries" }));
    await user.type(screen.getByLabelText("Message visitors see"), "Back on 5 January.");
    await user.click(screen.getByRole("button", { name: "Save and pause inquiries" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Pause inquiries?")).toBeInTheDocument();
    expect(actions.saveSettingsAction).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Pause inquiries" }));
    await waitFor(() =>
      expect(actions.saveSettingsAction).toHaveBeenCalledWith(
        "pause",
        0,
        input("Back on 5 January."),
        true,
      ),
    );
    expect(await screen.findByText("Inquiries are paused")).toBeInTheDocument();
  });

  it("sends the end time as UTC, never as a bare local string", async () => {
    actions.saveSettingsAction.mockResolvedValue({
      success: true,
      message: "Saved.",
      group: edit("pause"),
    });
    const user = userEvent.setup();
    render(<PauseForm group={edit("pause")} />);

    await user.click(screen.getByRole("switch", { name: "Pause inquiries" }));
    await user.type(screen.getByLabelText("Message visitors see"), "Away");
    await user.type(screen.getByLabelText(/Switch back on by itself/), "2030-01-05T09:00");
    await user.click(screen.getByRole("button", { name: "Save and pause inquiries" }));
    await user.click(await screen.findByRole("button", { name: "Pause inquiries" }));

    await waitFor(() => expect(actions.saveSettingsAction).toHaveBeenCalled());
    const sent = actions.saveSettingsAction.mock.calls[0]?.[2] as { ends_at: string };
    expect(sent.ends_at).toBe(new Date("2030-01-05T09:00").toISOString());
    expect(sent.ends_at.endsWith("Z")).toBe(true);
  });

  it("switching it off needs no confirm", async () => {
    actions.saveSettingsAction.mockResolvedValue({
      success: true,
      message: "Saved.",
      group: edit("pause", {
        content: { enabled: false, message: "Away", ends_at: "" },
        version: 2,
        isDefault: false,
      }),
    });
    const user = userEvent.setup();
    render(
      <PauseForm
        group={edit("pause", {
          content: { enabled: true, message: "Away", ends_at: "" },
          version: 1,
          isDefault: false,
        })}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Inquiries are paused until you switch the pause off.",
    );

    await user.click(screen.getByRole("switch", { name: "Pause inquiries" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(actions.saveSettingsAction).toHaveBeenCalledWith(
        "pause",
        1,
        { enabled: false, message: "Away", ends_at: "" },
        false,
      ),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Saved."));
  });

  it("shows an amber line at the top while paused, with the end time when there is one, and a calm line when on", () => {
    const { unmount } = render(
      <PauseForm
        group={edit("pause", {
          content: { enabled: true, message: "Away", ends_at: "2030-01-05T09:00:00.000Z" },
          version: 1,
          isDefault: false,
        })}
      />,
    );
    const note = screen.getByRole("status");
    expect(note).toHaveTextContent(/Inquiries are paused until/);
    expect(note.className).toContain("amber");
    unmount();

    render(<PauseForm group={edit("pause")} />);
    expect(screen.getByRole("status")).toHaveTextContent("Inquiries are on.");
  });

  it("uses a neutral confirm for turning the pause on: it can be switched off again", async () => {
    const user = userEvent.setup();
    render(<PauseForm group={edit("pause")} />);

    await user.click(screen.getByRole("switch", { name: "Pause inquiries" }));
    await user.type(screen.getByLabelText("Message visitors see"), "Away");
    await user.click(screen.getByRole("button", { name: "Save and pause inquiries" }));

    const confirm = within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Pause inquiries",
    });
    expect(confirm.className).not.toMatch(/(^|\s)bg-(destructive|danger|red)/);
  });
});

describe("ComplianceForm", () => {
  const compliance = edit("compliance");

  it("shows the current values with their limits", () => {
    render(<ComplianceForm group={compliance} />);

    expect(screen.getByLabelText("Minimum age")).toHaveValue(21);
    expect(screen.getByLabelText("Research-use reminder, in days")).toHaveValue(30);
    expect(screen.getByText(/from 18 to 99/)).toBeInTheDocument();
    expect(screen.getByText(/from 1 to 365/)).toBeInTheDocument();
  });

  it("refuses values outside the limits", async () => {
    const user = userEvent.setup();
    render(<ComplianceForm group={compliance} />);

    const age = screen.getByLabelText("Minimum age");
    await user.clear(age);
    await user.type(age, "17");
    await user.click(screen.getByRole("button", { name: "Review and save" }));

    expect(await screen.findByText("The minimum age must be 18 to 99.")).toBeInTheDocument();
    expect(actions.previewComplianceChangeAction).not.toHaveBeenCalled();
  });

  it("opens a warning that names the change, what it affects and the stale legal pages, and saves only on confirm", async () => {
    actions.previewComplianceChangeAction.mockResolvedValue({
      success: true,
      preview: {
        changes: ["Minimum age 21 → 18"],
        asksVisitorsAgain: true,
        staleLegalPages: ["Legal: Terms of Use"],
      },
    });
    actions.saveSettingsAction.mockResolvedValue({
      success: true,
      message: "Saved. The site follows within about a minute.",
      group: edit("compliance", {
        content: { minimum_age: 18, reminder_days: 30, ack_version: 2 },
        version: 1,
        isDefault: false,
      }),
    });
    const user = userEvent.setup();
    render(<ComplianceForm group={compliance} />);

    const age = screen.getByLabelText("Minimum age");
    await user.clear(age);
    await user.type(age, "18");
    await user.click(screen.getByRole("button", { name: "Review and save" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Minimum age 21 → 18")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/age gate|age and reminder shown to every visitor/),
    ).toBeInTheDocument();
    expect(within(dialog).getAllByText(/legal pages/).length).toBeGreaterThan(0);
    expect(within(dialog).getByText(/compliance decision/)).toBeInTheDocument();
    expect(within(dialog).getByText(/every visitor confirm again/)).toBeInTheDocument();
    expect(within(dialog).getByText(/updated by hand: Legal: Terms of Use/)).toBeInTheDocument();
    expect(actions.saveSettingsAction).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Confirm and save" }));
    await waitFor(() =>
      expect(actions.saveSettingsAction).toHaveBeenCalledWith(
        "compliance",
        0,
        { minimum_age: 18, reminder_days: 30 },
        true,
      ),
    );
    await waitFor(() =>
      expect(notify.success).toHaveBeenCalledWith("Saved. The site follows within about a minute."),
    );
  });

  it("cancelling saves nothing", async () => {
    actions.previewComplianceChangeAction.mockResolvedValue({
      success: true,
      preview: {
        changes: ["Research-use reminder 30 → 7 days"],
        asksVisitorsAgain: false,
        staleLegalPages: [],
      },
    });
    const user = userEvent.setup();
    render(<ComplianceForm group={compliance} />);

    const days = screen.getByLabelText("Research-use reminder, in days");
    await user.clear(days);
    await user.type(days, "7");
    await user.click(screen.getByRole("button", { name: "Review and save" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/are not asked again/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(actions.saveSettingsAction).not.toHaveBeenCalled();
  });

  it("says so, with no pop-up, when nothing changed", async () => {
    actions.previewComplianceChangeAction.mockResolvedValue({
      success: true,
      preview: { changes: [], asksVisitorsAgain: false, staleLegalPages: [] },
    });
    const user = userEvent.setup();
    render(<ComplianceForm group={compliance} />);

    await user.click(screen.getByRole("button", { name: "Review and save" }));

    await waitFor(() => expect(notify.info).toHaveBeenCalledWith("Nothing to save: no changes."));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the conflict message when someone saved first", async () => {
    actions.previewComplianceChangeAction.mockResolvedValue({
      success: true,
      preview: { changes: ["Minimum age 21 → 18"], asksVisitorsAgain: true, staleLegalPages: [] },
    });
    actions.saveSettingsAction.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "These settings changed since you opened them. Reload.",
    });
    const user = userEvent.setup();
    render(<ComplianceForm group={compliance} />);

    const age = screen.getByLabelText("Minimum age");
    await user.clear(age);
    await user.type(age, "18");
    await user.click(screen.getByRole("button", { name: "Review and save" }));
    await user.click(await screen.findByRole("button", { name: "Confirm and save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("changed since you opened them");
  });
});
