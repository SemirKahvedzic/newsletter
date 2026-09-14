"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import type { Role } from "@prisma/client";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Sidebar } from "@/components/nav/Sidebar";
import { SidebarFooter } from "@/components/nav/SidebarFooter";
import { BrandMark } from "@/components/shared/BrandMark";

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
          className="-ml-2 h-10 w-10 md:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" strokeWidth={1.5} />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-72 flex-col p-0">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <div className="border-b border-border/[0.14] px-6 py-5">
          <BrandMark href="/" width={140} />
          <p className="eyebrow mt-2">Editorial</p>
        </div>
        <div className="flex-1 overflow-auto py-2">
          <Sidebar role={role} isSuperAdmin={isSuperAdmin} />
        </div>
        <SidebarFooter userLabel={userLabel} role={role} signOutAction={signOutAction} />
      </SheetContent>
    </Sheet>
  );
}
