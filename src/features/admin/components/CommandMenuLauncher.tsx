"use client";

import dynamic from "next/dynamic";
import { SearchIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import type { AdminRole } from "@/lib/admin/roles";

// The palette (and `cmdk` with it) loads from the admin only, the first time it is needed.
const loadMenu = () => import("./CommandMenu");
const CommandMenu = dynamic(loadMenu, { ssr: false });

const noopSubscribe = (): (() => void) => () => undefined;

/**
 * The top-bar search button and the ⌘K / Ctrl K shortcut. This part is small and always present;
 * the palette itself is loaded on first use. Closing puts focus back where it was.
 */
export function CommandMenuLauncher({ role }: { role: AdminRole }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const before = useRef<HTMLElement | null>(null);
  const isMac = useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );

  const show = useCallback((): void => {
    before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setLoaded(true);
    setOpen(true);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        // Ours, not the browser's search box.
        event.preventDefault();
        if (open) setOpen(false);
        else show();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, show]);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={show}
        onPointerEnter={() => void loadMenu()}
        onFocus={() => void loadMenu()}
        aria-haspopup="dialog"
        aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
        className="bg-ink-100 text-ink-600 hover:bg-ink-200 hover:text-ink-950 max-sm:min-h-11 max-sm:min-w-11"
      >
        <SearchIcon aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Search</span>
        <kbd className="text-ink-600 bg-card ml-1 hidden rounded px-1.5 py-0.5 font-mono text-[11px] sm:inline">
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      </Button>
      {loaded ? (
        <CommandMenu
          role={role}
          open={open}
          onOpenChange={setOpen}
          returnFocusTo={() => before.current}
        />
      ) : null}
    </>
  );
}
