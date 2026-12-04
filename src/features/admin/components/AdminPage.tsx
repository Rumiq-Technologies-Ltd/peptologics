import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

/** `list` pages (tables) are wider than `form` pages (forms, Settings); both are centred. */
const WIDTHS = { list: "max-w-6xl", form: "max-w-4xl" } as const;

export type AdminPageWidth = keyof typeof WIDTHS;

export function AdminPage({
  width,
  className,
  children,
  enter = true,
  ...rest
}: {
  width: AdminPageWidth;
  className?: string;
  children: ReactNode;
  /** A short fade-in when the page arrives. Placeholders turn it off: they fade in on their own. */
  enter?: boolean;
} & Omit<React.ComponentProps<"div">, "className" | "children">) {
  return (
    <div
      className={cn("mx-auto w-full", enter && "admin-page-in", WIDTHS[width], className)}
      {...rest}
    >
      {children}
    </div>
  );
}

/**
 * The same fade for a page whose frame stays on screen (the Settings pages inside their menu).
 * It mounts once per navigation, so it does not run again on a re-render or an Undo.
 */
export function PageEnter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("admin-page-in space-y-6", className)}>{children}</div>;
}
