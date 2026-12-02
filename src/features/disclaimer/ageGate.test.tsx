import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));

import { RUO_STORAGE_KEY } from "@/constants/site";
import {
  hasValidAcknowledgement,
  recordAcknowledgement,
} from "@/features/disclaimer/acknowledgement";
import { ComplianceConfigProvider } from "@/features/disclaimer/complianceConfig";
import { DisclaimerGate } from "@/features/disclaimer/components/DisclaimerGate";
import { DisclaimerPrePaintScript } from "@/features/disclaimer/prePaintScript";

/**
 * The age gate under Settings (D50): the minimum age, the reminder period and the
 * acknowledgement version come from the server. The four visits that matter: first,
 * acknowledged, expired, and acknowledged before the minimum age was changed.
 */

/** The test runtime has no working localStorage, so this stands in with the same behaviour. */
function installStorage(): void {
  const memory = new Map<string, string>();
  const storage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, String(value)),
    removeItem: (key: string) => void memory.delete(key),
    clear: () => memory.clear(),
  };
  vi.stubGlobal("localStorage", storage);
  Object.defineProperty(window, "localStorage", { value: storage, configurable: true });
}

const DAY_MS = 86_400_000;
const NOW = new Date("2026-12-10T12:00:00.000Z").getTime();

function store(record: { v: number; at: number }): void {
  window.localStorage.setItem(RUO_STORAGE_KEY, JSON.stringify(record));
}

/** Runs the real pre-paint script, as the browser would before first paint. */
function runPrePaint(config: { ackVersion: number; reminderDays: number }): void {
  const element = DisclaimerPrePaintScript(config) as {
    props: { dangerouslySetInnerHTML: { __html: string } };
  };
  new Function(element.props.dangerouslySetInnerHTML.__html)();
}

function renderGate(config = { minimumAge: 21, reminderDays: 30, ackVersion: 1 }) {
  return render(
    <ComplianceConfigProvider {...config}>
      <DisclaimerGate />
    </ComplianceConfigProvider>,
  );
}

beforeEach(() => {
  installStorage();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-ruo");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("acknowledgement rules", () => {
  const rules = { ackVersion: 1, reminderDays: 30 };

  it("first visit: nothing stored, not acknowledged", () => {
    expect(hasValidAcknowledgement(rules)).toBe(false);
  });

  it("acknowledged visit: a fresh record under the current version counts", () => {
    store({ v: 1, at: NOW - 2 * DAY_MS });
    expect(hasValidAcknowledgement(rules)).toBe(true);
  });

  it("expired visit: a record older than the reminder period no longer counts", () => {
    store({ v: 1, at: NOW - 31 * DAY_MS });
    expect(hasValidAcknowledgement(rules)).toBe(false);
  });

  it("follows the reminder period from Settings", () => {
    store({ v: 1, at: NOW - 10 * DAY_MS });
    expect(hasValidAcknowledgement({ ackVersion: 1, reminderDays: 7 })).toBe(false);
    expect(hasValidAcknowledgement({ ackVersion: 1, reminderDays: 365 })).toBe(true);
  });

  it("acknowledged before the age change: an older version no longer counts", () => {
    store({ v: 1, at: NOW - DAY_MS });
    expect(hasValidAcknowledgement({ ackVersion: 2, reminderDays: 30 })).toBe(false);
  });

  it("records the current acknowledgement version", () => {
    recordAcknowledgement({ ackVersion: 3 });
    expect(JSON.parse(window.localStorage.getItem(RUO_STORAGE_KEY) ?? "{}")).toMatchObject({
      v: 3,
      at: NOW,
    });
  });

  it("records under the version, so a visit made before the change is asked again after it", () => {
    recordAcknowledgement({ ackVersion: 1 });
    expect(hasValidAcknowledgement({ ackVersion: 1, reminderDays: 30 })).toBe(true);
    expect(hasValidAcknowledgement({ ackVersion: 2, reminderDays: 30 })).toBe(false);
  });

  it("treats a corrupt or future-dated record as not acknowledged", () => {
    window.localStorage.setItem(RUO_STORAGE_KEY, "{not json");
    expect(hasValidAcknowledgement(rules)).toBe(false);
    store({ v: 1, at: NOW + DAY_MS });
    expect(hasValidAcknowledgement(rules)).toBe(false);
  });
});

describe("the pre-paint script", () => {
  it("first visit: leaves the gate in place", () => {
    runPrePaint({ ackVersion: 1, reminderDays: 30 });
    expect(document.documentElement.getAttribute("data-ruo")).toBeNull();
  });

  it("acknowledged visit: hides the gate before paint", () => {
    store({ v: 1, at: NOW - DAY_MS });
    runPrePaint({ ackVersion: 1, reminderDays: 30 });
    expect(document.documentElement.getAttribute("data-ruo")).toBe("ok");
  });

  it("expired visit: leaves the gate in place", () => {
    store({ v: 1, at: NOW - 31 * DAY_MS });
    runPrePaint({ ackVersion: 1, reminderDays: 30 });
    expect(document.documentElement.getAttribute("data-ruo")).toBeNull();
  });

  it("acknowledged before the age change: leaves the gate in place, so there is no flash of 'accepted'", () => {
    store({ v: 1, at: NOW - DAY_MS });
    runPrePaint({ ackVersion: 2, reminderDays: 30 });
    expect(document.documentElement.getAttribute("data-ruo")).toBeNull();
  });

  it("agrees with the runtime check for the same inputs", () => {
    for (const [v, ageDays, ackVersion, reminderDays] of [
      [1, 1, 1, 30],
      [1, 40, 1, 30],
      [1, 1, 2, 30],
      [2, 5, 2, 7],
      [2, 8, 2, 7],
    ] as const) {
      document.documentElement.removeAttribute("data-ruo");
      store({ v, at: NOW - ageDays * DAY_MS });
      runPrePaint({ ackVersion, reminderDays });
      expect(document.documentElement.getAttribute("data-ruo") === "ok").toBe(
        hasValidAcknowledgement({ ackVersion, reminderDays }),
      );
    }
  });
});

describe("DisclaimerGate", () => {
  it("first visit: shows the gate with the minimum age and reminder period from Settings", () => {
    renderGate({ minimumAge: 18, reminderDays: 7, ackVersion: 1 });

    expect(screen.getByLabelText("I am at least 18 years of age.")).toBeInTheDocument();
    expect(screen.getByText(/remembered on this device for 7/)).toBeInTheDocument();
  });

  it("uses the shipped defaults outside a provider", () => {
    render(<DisclaimerGate />);
    expect(screen.getByLabelText("I am at least 21 years of age.")).toBeInTheDocument();
    expect(screen.getByText(/remembered on this device for 30/)).toBeInTheDocument();
  });

  it("acknowledged visit: shows no gate", () => {
    store({ v: 1, at: NOW - DAY_MS });
    renderGate();
    expect(screen.queryByLabelText(/years of age/)).not.toBeInTheDocument();
  });

  it("expired visit: shows the gate again", () => {
    store({ v: 1, at: NOW - 31 * DAY_MS });
    renderGate();
    expect(screen.getByLabelText("I am at least 21 years of age.")).toBeInTheDocument();
  });

  it("acknowledged before the age change: asks again, with the new age", () => {
    store({ v: 1, at: NOW - DAY_MS });
    renderGate({ minimumAge: 18, reminderDays: 30, ackVersion: 2 });
    expect(screen.getByLabelText("I am at least 18 years of age.")).toBeInTheDocument();
  });

  it("confirming records the current version and releases the gate", async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    store({ v: 1, at: Date.now() - DAY_MS });
    renderGate({ minimumAge: 18, reminderDays: 30, ackVersion: 2 });

    for (const box of screen.getAllByRole("checkbox")) await user.click(box);
    await act(async () => {
      await user.click(screen.getByRole("button", { name: /Confirm/ }));
    });

    expect(JSON.parse(window.localStorage.getItem(RUO_STORAGE_KEY) ?? "{}")).toMatchObject({
      v: 2,
    });
    expect(screen.queryByLabelText(/years of age/)).not.toBeInTheDocument();
  });
});
