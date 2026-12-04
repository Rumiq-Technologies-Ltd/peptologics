"use client";

import { MenuIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { AdminRole } from "@/lib/admin/roles";

import { AdminNav } from "./AdminNav";
import { AdminMotion } from "./AdminMotion";
import { AdminNavigationProvider } from "./AdminNavigationProvider";
import { AdminTopBar } from "./AdminTopBar";

interface AdminShellProps {
  email: string;
  role: AdminRole;
  children: ReactNode;
}

function SidebarBrand() {
  return (
    <div className="flex items-center gap-2 px-3">
      <BrandLogo variant="mark" size={28} darkMark />
      <span className="bg-ink-100 text-ink-600 rounded px-1.5 py-0.5 text-xs font-medium">
        Admin
      </span>
    </div>
  );
}

/**
 * The admin frame: a white 248px sidebar from `lg`, a drawer below it, and a 56px top bar.
 * The only client state is whether the drawer is open.
 */
export function AdminShell({ email, role, children }: AdminShellProps) {
  const [open, setOpen] = useState(false);

  const menuButton = (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild className="lg:hidden">
        <Button variant="ghost" size="icon" aria-label="Open menu" className="size-11">
          <MenuIcon className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[280px]">
        <SheetHeader className="border-ink-200 border-b">
          <SheetTitle className="sr-only">PeptoLogics admin</SheetTitle>
          <SheetDescription className="sr-only">Admin navigation</SheetDescription>
          <SidebarBrand />
        </SheetHeader>
        <div className="p-4">
          <AdminNav role={role} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );

  return (
    <AdminMotion>
      <AdminNavigationProvider>
        <div className="bg-ink-50 flex min-h-screen">
          <aside className="border-ink-200 bg-card hidden w-[248px] shrink-0 border-r lg:block">
            <div className="sticky top-0 flex max-h-screen flex-col gap-6 overflow-y-auto p-4">
              <div className="flex h-8 items-center">
                <SidebarBrand />
              </div>
              <AdminNav role={role} />
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <AdminTopBar email={email} role={role} menuButton={menuButton} />
            <main id="admin-main" className="flex-1 p-4 sm:p-6 lg:p-8">
              {children}
            </main>
          </div>
        </div>
      </AdminNavigationProvider>
    </AdminMotion>
  );
}
