import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { db } from "@/lib/db";
import { UsersClient } from "./UsersClient";

export default async function UsersPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.role, "user:manage")) redirect("/");

  const users = await db.user.findMany({
    orderBy: [{ protected: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      protected: true,
      createdAt: true,
      lastSeenAt: true,
      invitedBy: { select: { email: true, name: true } },
      _count: { select: { stories: true, storyFolders: true } },
    },
  });

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Access</p>
        <h1 className="font-display text-3xl tracking-tight">Users</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Invite team members and manage their access. The protected admin can't be removed; everyone else can.
        </p>
      </header>
      <UsersClient initialUsers={users} currentUserId={session.user.id} />
    </div>
  );
}
