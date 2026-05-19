"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import type { Role } from "@prisma/client";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sidebar } from "@/components/nav/Sidebar";

type Props = {
  role: Role;
  isSuperAdmin: boolean;
  userLabel: string;
  signOutAction: () => Promise<void>;
};

export function MobileNav({ role, isSuperAdmin, userLabel, signOutAction }: Props) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden -ml-2 h-10 w-10"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" strokeWidth={1.5} />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-72 flex-col p-0">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <div className="border-b p-6">
          <Link href="/" className="block">
            <p className="eyebrow">Editorial</p>
            <h1 className="font-display text-xl tracking-tight">Roarington</h1>
          </Link>
        </div>
        <div className="flex-1 overflow-auto">
          <Sidebar role={role} isSuperAdmin={isSuperAdmin} />
        </div>
        <div className="border-t p-4 text-xs">
          <p className="truncate font-medium">{userLabel}</p>
          <p className="mt-1 flex items-center gap-2 text-muted-foreground">
            <Badge variant="outline">{role.toLowerCase()}</Badge>
          </p>
          <form action={signOutAction} className="mt-3">
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              className="w-full justify-start px-0 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground"
            >
              Sign out
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
