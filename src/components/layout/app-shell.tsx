"use client";

import * as React from "react";
import { Menu } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";
import { adminNav, patientNav } from "./nav-config";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

interface AppShellProps {
  /** Which navigation to show. The icon components live client-side only, so
   *  the server passes a string key rather than the (non-serializable) array. */
  navKey: "admin" | "patient";
  user: { name: string; email: string | null; avatarUrl?: string | null; roleLabel: string };
  topbarExtras?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ navKey, user, topbarExtras, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const nav = navKey === "admin" ? adminNav : patientNav;

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-card lg:flex">
        <div className="flex h-16 items-center border-b px-5">
          <Logo />
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNav items={nav} />
        </div>
        <div className="border-t p-4 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">{user.roleLabel}</p>
          <p className="truncate">{user.email}</p>
        </div>
      </aside>

      {/* Main column */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur sm:px-6">
          {/* Mobile menu */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <div className="flex h-16 items-center border-b px-5">
                <Logo />
              </div>
              <div className="p-3">
                <SidebarNav items={nav} onNavigate={() => setMobileOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>

          <div className="flex flex-1 items-center gap-3">{topbarExtras}</div>

          <ThemeToggle />
          <UserMenu
            name={user.name}
            email={user.email}
            avatarUrl={user.avatarUrl}
            roleLabel={user.roleLabel}
          />
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
