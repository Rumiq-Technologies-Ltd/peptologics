import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, MotionConfig, domMax } from "motion/react";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
} from "./DataTable";
import { StatusBadge } from "./StatusBadge";
import { StickySaveBar } from "./StickySaveBar";
import { UnsavedMarker } from "./UnsavedMarker";

/** The features loaded at once, as `AdminMotion` loads them a moment after first paint. */
function WithMotion({ children, reduce = false }: { children: ReactNode; reduce?: boolean }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion={reduce ? "always" : "never"}>{children}</MotionConfig>
    </LazyMotion>
  );
}

afterEach(() => vi.unstubAllGlobals());

function Rows({ ids }: { ids: string[] }) {
  return (
    <DataTable>
      <DataTableHeader>
        <DataTableHeadCell>Name</DataTableHeadCell>
      </DataTableHeader>
      <DataTableBody>
        {ids.map((id) => (
          <DataTableRow key={id} aria-label={`row ${id}`}>
            <DataTableCell>{id}</DataTableCell>
          </DataTableRow>
        ))}
      </DataTableBody>
    </DataTable>
  );
}

function Archivable() {
  const [ids, setIds] = useState(["a", "b", "c"]);
  return (
    <>
      <button type="button" onClick={() => setIds((now) => now.filter((id) => id !== "b"))}>
        archive b
      </button>
      <button type="button" onClick={() => setIds(["a", "b", "c"])}>
        undo
      </button>
      <Rows ids={ids} />
    </>
  );
}

const rowNames = () =>
  screen
    .queryAllByRole("row")
    .map((row) => row.getAttribute("aria-label"))
    .filter(Boolean);

describe("rows leaving and returning", () => {
  it("fades a removed row out, leaves the others in order, and Undo brings it back once", async () => {
    render(
      <WithMotion>
        <Archivable />
      </WithMotion>,
    );
    expect(rowNames()).toEqual(["row a", "row b", "row c"]);

    await userEvent.click(screen.getByRole("button", { name: "archive b" }));
    // While it fades it is still there, and fading.
    expect(screen.queryByLabelText("row b")).not.toBeNull();
    await waitFor(() => expect(rowNames()).toEqual(["row a", "row c"]), { timeout: 2000 });

    await userEvent.click(screen.getByRole("button", { name: "undo" }));
    await waitFor(() => expect(rowNames()).toEqual(["row a", "row b", "row c"]), { timeout: 2000 });
    // No duplicate of any row, now or after the animation settles.
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 400))));
    expect(rowNames()).toEqual(["row a", "row b", "row c"]);
  });

  it("does not animate the rows that are there at first paint", () => {
    render(
      <WithMotion>
        <Rows ids={["a", "b"]} />
      </WithMotion>,
    );
    for (const row of screen.getAllByRole("row").slice(1)) {
      expect(row.style.opacity === "" || row.style.opacity === "1").toBe(true);
    }
  });

  it("removes a row at once where no animation features are loaded (no stuck rows)", async () => {
    render(<Archivable />);
    await userEvent.click(screen.getByRole("button", { name: "archive b" }));
    expect(rowNames()).toEqual(["row a", "row c"]);
  });
});

describe("a status that changes", () => {
  it("cross-fades the badge: the old one goes, the new one is there, never two", async () => {
    const { rerender } = render(
      <WithMotion>
        <StatusBadge domain="order" status="new" />
      </WithMotion>,
    );
    expect(screen.getByText("New")).toBeInTheDocument();

    rerender(
      <WithMotion>
        <StatusBadge domain="order" status="contacted" />
      </WithMotion>,
    );
    await waitFor(() => expect(screen.getByText("Contacted")).toBeInTheDocument(), {
      timeout: 2000,
    });
    await waitFor(() => expect(screen.queryByText("New")).toBeNull(), { timeout: 2000 });
    expect(document.querySelectorAll("[data-tone]")).toHaveLength(1);
  });
});

describe("the bottom save bar", () => {
  it("slides up when there is a change and away when it is undone or saved", async () => {
    const { rerender } = render(
      <WithMotion>
        <StickySaveBar dirty={false} onDiscard={() => undefined} />
      </WithMotion>,
    );
    expect(screen.queryByRole("region", { name: "Unsaved changes" })).toBeNull();

    rerender(
      <WithMotion>
        <StickySaveBar dirty onDiscard={() => undefined} />
      </WithMotion>,
    );
    const bar = await screen.findByRole("region", { name: "Unsaved changes" });
    expect(bar.className).toContain("sticky");

    rerender(
      <WithMotion>
        <StickySaveBar dirty={false} onDiscard={() => undefined} />
      </WithMotion>,
    );
    await waitFor(
      () => expect(screen.queryByRole("region", { name: "Unsaved changes" })).toBeNull(),
      {
        timeout: 2000,
      },
    );
  });

  it("shows and hides at once where no animation features are loaded", () => {
    const { rerender } = render(<StickySaveBar dirty onDiscard={() => undefined} />);
    expect(screen.getByRole("region", { name: "Unsaved changes" })).toBeInTheDocument();
    rerender(<StickySaveBar dirty={false} onDiscard={() => undefined} />);
    expect(screen.queryByRole("region", { name: "Unsaved changes" })).toBeNull();
  });

  it("starts below its place and moves up, but does not move at all for reduced motion", async () => {
    const { rerender, unmount } = render(
      <WithMotion>
        <StickySaveBar dirty={false} onDiscard={() => undefined} />
      </WithMotion>,
    );
    rerender(
      <WithMotion>
        <StickySaveBar dirty onDiscard={() => undefined} />
      </WithMotion>,
    );
    const moving = await screen.findByRole("region", { name: "Unsaved changes" });
    // Mid-slide: below its place, moving up (the exact frame depends on the timer).
    const offset = Number(/translateY\(([\d.]+)px\)/.exec(moving.style.transform)?.[1] ?? 0);
    expect(offset).toBeGreaterThan(0);
    expect(offset).toBeLessThanOrEqual(24);
    unmount();

    const calm = render(
      <WithMotion reduce>
        <StickySaveBar dirty={false} onDiscard={() => undefined} />
      </WithMotion>,
    );
    calm.rerender(
      <WithMotion reduce>
        <StickySaveBar dirty onDiscard={() => undefined} />
      </WithMotion>,
    );
    const still = await screen.findByRole("region", { name: "Unsaved changes" });
    await waitFor(() => expect(still.style.transform).not.toContain("translateY(24px)"));
  });
});

describe("the unsaved marker", () => {
  it("fades in when there is something unsaved and out when there is not", async () => {
    const { rerender } = render(
      <WithMotion>
        <UnsavedMarker show={false} />
      </WithMotion>,
    );
    expect(screen.queryByText("Unsaved changes")).toBeNull();

    rerender(
      <WithMotion>
        <UnsavedMarker show />
      </WithMotion>,
    );
    expect(await screen.findByText("Unsaved changes")).toBeInTheDocument();

    rerender(
      <WithMotion>
        <UnsavedMarker show={false} />
      </WithMotion>,
    );
    await waitFor(() => expect(screen.queryByText("Unsaved changes")).toBeNull(), {
      timeout: 2000,
    });
  });
});

describe("how motion is loaded", () => {
  const SRC = path.join(process.cwd(), "src");
  const ADMIN = path.join(SRC, "features", "admin");

  function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((entry) => {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) return sources(full);
      return /\.(ts|tsx)$/.test(entry) && !/\.test\./.test(entry) ? [full] : [];
    });
  }

  it("is imported only by the admin, so no public page or shared public component pulls it in", () => {
    const offenders = sources(SRC)
      .filter((file) => !file.startsWith(ADMIN))
      .filter((file) =>
        /from "(motion|motion\/[a-z-]+|framer-motion)"/.test(readFileSync(file, "utf8")),
      );

    expect(offenders.map((file) => path.relative(SRC, file))).toEqual([]);
  });

  it("loads the animation features asynchronously, in a chunk of their own, with only the small m components", () => {
    const setup = readFileSync(path.join(ADMIN, "components", "AdminMotion.tsx"), "utf8");
    expect(setup).toContain('import("./motionFeatures")');
    expect(setup).toContain("LazyMotion");
    expect(setup).toContain("strict");
    expect(setup).toContain('reducedMotion="user"');

    for (const file of sources(ADMIN)) {
      const text = readFileSync(file, "utf8");
      // The full `motion` components would defeat LazyMotion.
      expect(text, file).not.toMatch(/import \{[^}]*\bmotion\b[^}]*\} from "motion\/react"/);
    }
  });

  it("is mounted once, by the admin shell", () => {
    const shell = readFileSync(path.join(ADMIN, "components", "AdminShell.tsx"), "utf8");
    expect(shell).toContain("<AdminMotion>");
  });
});
