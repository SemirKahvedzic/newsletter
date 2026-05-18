"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FileText, ScrollText, Settings as SettingsIcon, Users, Languages, Image as ImageIcon, Mail, Share2, Cloud } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Role } from "@prisma/client";

type Item = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
  superAdminOnly?: boolean;
};

const items: Item[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/translate", label: "Translate", icon: Languages },
  { href: "/images", label: "Images", icon: ImageIcon },
  { href: "/stories", label: "Stories", icon: FileText },
  { href: "/contentful", label: "Contentful", icon: Cloud },
  { href: "/newsletter", label: "Newsletter", icon: Mail },
  { href: "/social", label: "Social", icon: Share2 },
  { href: "/users", label: "Users", icon: Users, adminOnly: true },
  { href: "/logs", label: "Logs", icon: ScrollText, superAdminOnly: true },
  { href: "/settings", label: "Settings", icon: SettingsIcon, adminOnly: true },
];

export function Sidebar({ role, isSuperAdmin }: { role: Role; isSuperAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1 p-2">
      {items
        .filter((item) => {
          if (item.superAdminOnly) return isSuperAdmin;
          if (item.adminOnly) return role === "ADMIN";
          return true;
        })
        .map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-sm px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-secondary font-medium text-foreground"
                  : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} />
              {item.label}
            </Link>
          );
        })}
    </nav>
  );
}
