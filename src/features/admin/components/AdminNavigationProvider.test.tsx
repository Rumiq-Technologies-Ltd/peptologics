/* eslint-disable @next/next/no-html-link-for-pages -- the probe uses real anchors to test the click listener */
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const place = vi.hoisted(() => ({ path: "/admin/orders", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => place.path,
  useSearchParams: () => new URLSearchParams(place.search),
}));

import { LoadingMarker } from "./LoadingMarker";
import {
  AdminNavigationProvider,
  PENDING_FAILSAFE_MS,
  addressOf,
  navigationTarget,
  usePendingNavigation,
} from "./AdminNavigationProvider";

function Probe() {
  const { pendingHref, start } = usePendingNavigation();
  return (
    <div>
      <p data-testid="pending">{pendingHref ?? "none"}</p>
      <button type="button" onClick={() => start("/admin/discounts")}>
        palette
      </button>
      <a href="/admin/customers">customers</a>
      <a href="/admin/orders?status=new">new orders</a>
      <a href="/admin/orders">this page</a>
      <a href="/admin/orders#top">hash only</a>
      <a href="#admin-main">skip link</a>
      <a href="/admin/staff" target="_blank">
        other tab
      </a>
      <a href="/admin/staff" download>
        download
      </a>
      <a href="https://example.com/admin/staff">external</a>
      <a href="/products">public page</a>
      <a href="/admin/settings" onClick={(event) => event.preventDefault()}>
        cancelled
      </a>
    </div>
  );
}

function renderProvider() {
  return render(
    <AdminNavigationProvider>
      <Probe />
    </AdminNavigationProvider>,
  );
}

const pending = () => screen.getByTestId("pending").textContent;
/** The provider decides after the click handlers have run. */
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 5))));

beforeEach(() => {
  place.path = "/admin/orders";
  place.search = "";
});
afterEach(() => vi.useRealTimers());

describe("what counts as a navigation", () => {
  it("starts on a plain click on another admin page", async () => {
    renderProvider();
    await userEvent.click(screen.getByRole("link", { name: "customers" }));
    await settle();
    expect(pending()).toBe("/admin/customers");
  });

  it("treats a change of query only (a status tab) as a navigation", async () => {
    renderProvider();
    await userEvent.click(screen.getByRole("link", { name: "new orders" }));
    await settle();
    expect(pending()).toBe("/admin/orders?status=new");
  });

  it.each([
    ["the same URL", "this page"],
    ["a hash-only link", "hash only"],
    ["the skip link", "skip link"],
    ["a link that opens another tab", "other tab"],
    ["a download", "download"],
    ["another site", "external"],
    ["a page outside the admin", "public page"],
  ])("ignores %s", async (_name, label) => {
    renderProvider();
    await userEvent.click(screen.getByRole("link", { name: label }));
    await settle();
    expect(pending()).toBe("none");
  });

  it.each([
    ["a middle click", { button: 1 }],
    ["a command click", { metaKey: true }],
    ["a control click", { ctrlKey: true }],
    ["a shift click", { shiftKey: true }],
    ["an alt click", { altKey: true }],
  ])("ignores %s", async (_name, init) => {
    renderProvider();
    const link = screen.getByRole("link", { name: "customers" });
    await act(async () => {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init }));
    });
    await settle();
    expect(pending()).toBe("none");
  });

  it("does nothing when another handler cancels the navigation (the Leave this page? Cancel)", async () => {
    renderProvider();
    await userEvent.click(screen.getByRole("link", { name: "cancelled" }));
    await settle();
    expect(pending()).toBe("none");
  });

  it("does nothing when a guard cancels it after the provider has seen the click", async () => {
    renderProvider();
    // A guard registered later in the capture phase, like `useUnsavedChangesGuard`'s.
    const guard = (event: Event) => event.preventDefault();
    document.addEventListener("click", guard, true);
    try {
      await userEvent.click(screen.getByRole("link", { name: "customers" }));
      await settle();
      expect(pending()).toBe("none");
    } finally {
      document.removeEventListener("click", guard, true);
    }
  });
});

describe("how it ends", () => {
  it("clears as soon as the page arrives, for a new path", async () => {
    const view = renderProvider();
    await userEvent.click(screen.getByRole("link", { name: "customers" }));
    await settle();
    expect(pending()).toBe("/admin/customers");

    place.path = "/admin/customers";
    view.rerender(
      <AdminNavigationProvider>
        <Probe />
      </AdminNavigationProvider>,
    );
    expect(pending()).toBe("none");
  });

  it("clears when only the query changed, once the filtered page arrives", async () => {
    const view = renderProvider();
    await userEvent.click(screen.getByRole("link", { name: "new orders" }));
    await settle();
    expect(pending()).toBe("/admin/orders?status=new");

    place.search = "status=new";
    view.rerender(
      <AdminNavigationProvider>
        <Probe />
      </AdminNavigationProvider>,
    );
    expect(pending()).toBe("none");
  });

  it("stops by itself after 15 seconds if the page never arrives", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderProvider();
    await userEvent
      .click(screen.getByRole("link", { name: "customers" }), {
        advanceTimers: vi.advanceTimersByTime,
      } as never)
      .catch(() => undefined);
    await act(async () => void vi.advanceTimersByTime(10));
    expect(pending()).toBe("/admin/customers");

    await act(async () => void vi.advanceTimersByTime(PENDING_FAILSAFE_MS + 10));
    expect(pending()).toBe("none");
  });

  it("starts from the palette", async () => {
    renderProvider();
    await userEvent.click(screen.getByRole("button", { name: "palette" }));
    expect(pending()).toBe("/admin/discounts");
  });
});

describe("helpers", () => {
  it("reduces an address to path and query, never the hash", () => {
    expect(addressOf("/admin/orders?status=new#x", "http://localhost/admin")).toBe(
      "/admin/orders?status=new",
    );
    expect(addressOf("http://[bad", "http://localhost")).toBeNull();
  });

  it("finds the target of a click on an element inside a link", () => {
    const link = document.createElement("a");
    link.href = "/admin/staff";
    const icon = document.createElement("span");
    link.append(icon);
    document.body.append(link);
    const where = {
      href: `${window.location.origin}/admin`,
      origin: window.location.origin,
      pathname: "/admin",
      search: "",
    };

    expect(
      navigationTarget(
        { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, target: icon },
        where,
      ),
    ).toBe("/admin/staff");
    link.remove();
  });
});

describe("skeleton registration", () => {
  it("reports a mounted loading skeleton and clears it on unmount", () => {
    function Probe() {
      const { skeletonMounted } = usePendingNavigation();
      return <p>{skeletonMounted ? "skeleton" : "none"}</p>;
    }
    const view = render(
      <AdminNavigationProvider>
        <Probe />
        <LoadingMarker />
      </AdminNavigationProvider>,
    );
    expect(screen.getByText("skeleton")).toBeInTheDocument();

    view.rerender(
      <AdminNavigationProvider>
        <Probe />
      </AdminNavigationProvider>,
    );
    expect(screen.getByText("none")).toBeInTheDocument();
  });
});
