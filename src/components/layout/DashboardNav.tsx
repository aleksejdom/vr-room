"use client";

import Link from "next/link";
import { ChevronDown, LogOut } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logoutUser } from "@/lib/actions/auth";

export function DashboardNav({ user }: { user: { name?: string | null; email?: string | null } }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/dashboard" aria-label="VR-Rooms, zu den Projekten">
          <Logo />
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger className="-mr-2 inline-flex h-10 min-w-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium hover:bg-secondary">
            <span className="max-w-40 truncate">{user.name || user.email}</span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <p className="truncate px-2.5 py-2 text-sm text-muted-foreground">{user.email}</p>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => logoutUser()}>
              <LogOut />
              Abmelden
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
