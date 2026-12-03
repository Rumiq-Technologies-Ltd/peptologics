import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

/** `list` pages (tables) are wider than `form` pages (forms, Settings); both are centred. */
const WIDTHS = { list: "max-w-6xl", form: "max-w-4xl" } as const;

export type AdminPageWidth = keyof typeof WIDTHS;

export function AdminPage({
  width,
  className,
  children,
  ...rest
}: {
  width: AdminPageWidth;
  className?: string;
  children: ReactNode;
} & Omit<React.ComponentProps<"div">, "className" | "children">) {
  return (
    <div className={cn("mx-auto w-full", WIDTHS[width], className)} {...rest}>
      {children}
    </div>
  );
}
