import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ enabled: false, theme: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "admin_theme" && state.theme ? { name, value: state.theme } : undefined,
  }),
}));

vi.mock("@/lib/env", () => ({
  get adminEnabled() {
    return state.enabled;
  },
}));
vi.mock("@/components/layout/fonts", () => ({
  displaySans: { variable: "a" },
  plexMono: { variable: "b" },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

import AdminRootLayout from "./layout";

beforeEach(() => {
  state.enabled = false;
  state.theme = undefined;
});

/** The `<html>` element the layout returns. */
async function html(): Promise<{ className: string; "data-theme": string }> {
  state.enabled = true;
  const tree = (await AdminRootLayout({ children: null } as never)) as {
    props: { className: string; "data-theme": string };
  };
  return tree.props;
}

describe("the admin root layout", () => {
  it("is a 404 when the admin is disabled, so /admin does not exist in production", async () => {
    await expect(AdminRootLayout({ children: null } as never)).rejects.toThrow("NOT_FOUND");
  });

  it("renders when enabled", async () => {
    state.enabled = true;
    await expect(AdminRootLayout({ children: null } as never)).resolves.toBeDefined();
  });

  it("renders Light with no dark class when there is no theme cookie", async () => {
    const root = await html();
    expect(root["data-theme"]).toBe("light");
    expect(root.className.split(" ")).not.toContain("dark");
  });

  it("renders the Dark class on the server, so the first paint is already dark", async () => {
    state.theme = "dark";
    const root = await html();
    expect(root["data-theme"]).toBe("dark");
    expect(root.className.split(" ")).toContain("dark");
  });

  it("renders data-theme=system for Follow my computer, with no dark class (CSS decides)", async () => {
    state.theme = "system";
    const root = await html();
    expect(root["data-theme"]).toBe("system");
    expect(root.className.split(" ")).not.toContain("dark");
  });

  it("treats an unknown cookie value as Light", async () => {
    state.theme = "purple";
    expect((await html())["data-theme"]).toBe("light");
  });
});
