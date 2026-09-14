import { redirect } from "next/navigation";
import { auth, signOut } from "@/lib/auth";
import { Sidebar } from "@/components/nav/Sidebar";
import { MobileNav } from "@/components/nav/MobileNav";
import { SidebarFooter } from "@/components/nav/SidebarFooter";
import { BrandMark } from "@/components/shared/BrandMark";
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
      <div className="grid grid-cols-1 md:grid-cols-[248px_1fr]">
        <aside className="hidden border-r border-border/[0.14] bg-card md:flex md:min-h-screen md:flex-col">
          <div className="border-b border-border/[0.14] px-6 py-5">
            <BrandMark href="/" width={140} />
            <p className="eyebrow mt-2">Editorial</p>
          </div>
          <div className="flex-1 overflow-auto py-2">
            <Sidebar role={session.user.role} isSuperAdmin={superAdmin} />
          </div>
          <SidebarFooter
            userLabel={userLabel}
            role={session.user.role}
            signOutAction={signOutAction}
          />
        </aside>

        <div className="flex min-h-screen min-w-0 flex-col">
          {/* Mobile-only bar. On desktop the sidebar carries the brand, so no
              header is rendered and pages start at the top of the viewport. */}
          <header className="flex h-14 items-center gap-2 border-b border-border/[0.14] bg-card px-4 md:hidden">
            <MobileNav
              role={session.user.role}
              isSuperAdmin={superAdmin}
              userLabel={userLabel}
              signOutAction={signOutAction}
            />
            <BrandMark href="/" width={118} />
          </header>
          <main className="min-w-0 flex-1 overflow-x-clip p-4 sm:p-6 md:p-8 lg:p-10">{children}</main>
        </div>
      </div>
    </div>
  );
}
