import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import { Sidebar } from "@/components/nav/Sidebar";
import { MobileNav } from "@/components/nav/MobileNav";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { isSuperAdminSession } from "@/lib/auth/superAdmin";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const superAdmin = isSuperAdminSession(session);
  const userLabel = session.user.name ?? session.user.email ?? "";

  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="grid grid-cols-1 md:grid-cols-[240px_1fr]">
        <aside className="hidden border-r bg-card md:flex md:flex-col md:min-h-screen">
          <div className="border-b p-6">
            <Link href="/" className="block">
              <p className="eyebrow">Editorial</p>
              <h1 className="font-display text-xl tracking-tight">Roarington</h1>
            </Link>
          </div>
          <div className="flex-1 overflow-auto">
            <Sidebar role={session.user.role} isSuperAdmin={superAdmin} />
          </div>
          <div className="border-t p-4 text-xs">
            <p className="truncate font-medium">{userLabel}</p>
            <p className="mt-1 flex items-center gap-2 text-muted-foreground">
              <Badge variant="outline">{session.user.role.toLowerCase()}</Badge>
            </p>
            <form action={signOutAction} className="mt-3">
              <Button type="submit" variant="ghost" size="sm" className="w-full justify-start px-0 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground">
                Sign out
              </Button>
            </form>
          </div>
        </aside>

        <div className="flex min-h-screen min-w-0 flex-col">
          <header className="flex h-14 items-center justify-between border-b bg-card px-4 md:px-6">
            <div className="flex items-center gap-2 md:hidden">
              <MobileNav
                role={session.user.role}
                isSuperAdmin={superAdmin}
                userLabel={userLabel}
                signOutAction={signOutAction}
              />
              <Link href="/" className="font-display text-lg tracking-tight">Roarington</Link>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <ThemeToggle />
            </div>
          </header>
          <main className="min-w-0 flex-1 overflow-x-clip p-4 sm:p-6 md:p-8 lg:p-10">{children}</main>
        </div>
      </div>
    </div>
  );
}
