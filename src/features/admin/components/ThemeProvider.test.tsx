import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toaster = vi.hoisted(() => ({ props: null as Record<string, unknown> | null }));
vi.mock("@/components/ui/sonner", () => ({
  Toaster: (props: Record<string, unknown>) => {
    toaster.props = props;
    return null;
  },
}));

import { AdminToaster } from "./AdminToaster";
import { ThemeProvider, useAdminTheme } from "./ThemeProvider";
import { UserMenu } from "./UserMenu";

function Probe() {
  const { theme, setTheme } = useAdminTheme();
  return (
    <>
      <p>current: {theme}</p>
      <button onClick={() => setTheme("system")}>use system</button>
      <button onClick={() => setTheme("dark")}>use dark</button>
      <button onClick={() => setTheme("light")}>use light</button>
    </>
  );
}

const root = document.documentElement;

beforeEach(() => {
  root.classList.remove("dark");
  delete root.dataset.theme;
});
afterEach(() => {
  document.cookie = "admin_theme=; Max-Age=0; Path=/";
});

describe("ThemeProvider", () => {
  it("switches <html> at once and keeps the cookie, with no reload", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider initial="light">
        <Probe />
      </ThemeProvider>,
    );

    await user.click(screen.getByText("use dark"));
    expect(root).toHaveClass("dark");
    expect(root.dataset.theme).toBe("dark");
    expect(screen.getByText("current: dark")).toBeInTheDocument();

    await user.click(screen.getByText("use system"));
    expect(root).not.toHaveClass("dark");
    expect(root.dataset.theme).toBe("system");

    await user.click(screen.getByText("use light"));
    expect(root).not.toHaveClass("dark");
    expect(root.dataset.theme).toBe("light");
  });

  it("writes the admin_theme cookie on a change", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(document, "cookie", "set");
    render(
      <ThemeProvider initial="light">
        <Probe />
      </ThemeProvider>,
    );
    await user.click(screen.getByText("use dark"));
    expect(write).toHaveBeenCalledWith(expect.stringContaining("admin_theme=dark"));
    expect(write.mock.calls.at(-1)?.[0]).toContain("Path=/admin");
    write.mockRestore();
  });

  it("makes the toasts follow the theme, including 'system'", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider initial="dark">
        <Probe />
        <AdminToaster />
      </ThemeProvider>,
    );
    expect(toaster.props?.theme).toBe("dark");
    await user.click(screen.getByText("use system"));
    expect(toaster.props?.theme).toBe("system");
    await user.click(screen.getByText("use light"));
    expect(toaster.props?.theme).toBe("light");
  });
});

describe("Account menu theme choice", () => {
  it("lists Light, Dark and Follow my computer as radio items, with the current one checked", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider initial="system">
        <UserMenu email="owner@example.com" role="owner" />
      </ThemeProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Account menu" }));

    const group = screen.getByRole("group", { name: "Theme" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("menuitemradio", { name: "Light" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByRole("menuitemradio", { name: "Follow my computer" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("applies a choice at once", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider initial="light">
        <UserMenu email="owner@example.com" role="owner" />
      </ThemeProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Dark" }));

    expect(root).toHaveClass("dark");
    expect(root.dataset.theme).toBe("dark");
  });
});
