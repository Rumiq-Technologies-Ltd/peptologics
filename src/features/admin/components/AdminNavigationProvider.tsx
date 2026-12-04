"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/**
 * Which admin address a click is taking the browser to, from the click until the page is there.
 * The sidebar, the Settings menu and the status tabs read it, so the clicked item looks selected at
 * once, and the progress bar reads it to show a slow load.
 *
 * One listener on the document sees every admin link, including those inside server components,
 * which a per-link hook could not reach; the ⌘K palette calls `start` itself when it opens a page.
 */
interface AdminNavigation {
  /** The address (path and query) being opened, or null when nothing is loading. */
  pendingHref: string | null;
  start: (href: string) => void;
  /** True while a route's loading skeleton is on screen (the URL has changed, the page has not). */
  skeletonMounted: boolean;
  /** Called by a mounted skeleton; returns the function that unregisters it. */
  registerSkeleton: () => () => void;
}

const NavigationContext = createContext<AdminNavigation>({
  pendingHref: null,
  start: () => undefined,
  skeletonMounted: false,
  registerSkeleton: () => () => undefined,
});

export function usePendingNavigation(): AdminNavigation {
  return useContext(NavigationContext);
}

/** If a navigation never arrives (a refused or failed one), the feedback stops by itself. */
export const PENDING_FAILSAFE_MS = 15_000;

/** The part of an address that decides which page it is: path and query, never the hash. */
export function addressOf(href: string, base: string): string | null {
  try {
    const url = new URL(href, base);
    return url.pathname + url.search;
  } catch {
    return null;
  }
}

/**
 * The address a click on this link would open in the admin, or null when it would not navigate
 * there: another site, another tab, a download, a modified click, the page we are already on
 * (a hash-only link such as the skip link), or something outside `/admin`.
 */
export function navigationTarget(
  event: Pick<MouseEvent, "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey" | "target">,
  location: Pick<Location, "href" | "origin" | "pathname" | "search">,
): string | null {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return null;
  }
  const anchor = (event.target as Element | null)?.closest?.("a[href]");
  if (!(anchor instanceof HTMLAnchorElement)) return null;

  const target = anchor.getAttribute("target");
  if (target && target !== "_self") return null;
  if (anchor.hasAttribute("download")) return null;

  const url = new URL(anchor.href, location.href);
  if (url.origin !== location.origin) return null;
  if (url.pathname !== "/admin" && !url.pathname.startsWith("/admin/")) return null;

  const address = url.pathname + url.search;
  // The same page (a hash-only link, or a click on where we already are) goes nowhere.
  return address === location.pathname + location.search ? null : address;
}

export function AdminNavigationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const current = pathname + (search ? `?${search}` : "");

  // `from` is where we were when the click happened: once the address differs, the page has
  // arrived and the pending state is over, with no effect needed to clear it.
  const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
  const currentRef = useRef(current);
  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  const start = useCallback((href: string): void => {
    const address = addressOf(href, window.location.href);
    if (address === null || address === currentRef.current) return;
    setPending({ href: address, from: currentRef.current });
  }, []);

  useEffect(() => {
    function onClick(event: MouseEvent): void {
      const address = navigationTarget(event, window.location);
      if (address === null) return;
      // Wait until every other click handler has run: the unsaved-changes guard cancels a
      // navigation with `preventDefault`, and then nothing is loading.
      setTimeout(() => {
        if (!event.defaultPrevented) start(address);
      }, 0);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [start]);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setPending(null), PENDING_FAILSAFE_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  // Every route has a loading boundary, so the new URL commits almost at once and `pendingHref`
  // clears within milliseconds. The skeleton that replaces the page keeps the load visible.
  const [skeletons, setSkeletons] = useState(0);
  const registerSkeleton = useCallback((): (() => void) => {
    setSkeletons((count) => count + 1);
    return () => setSkeletons((count) => count - 1);
  }, []);

  const pendingHref = pending && pending.from === current ? pending.href : null;
  const skeletonMounted = skeletons > 0;
  const value = useMemo(
    () => ({ pendingHref, start, skeletonMounted, registerSkeleton }),
    [pendingHref, start, skeletonMounted, registerSkeleton],
  );

  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}
