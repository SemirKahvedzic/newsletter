import { db } from "@/lib/db";
import type { Session } from "next-auth";

// Only this specific protected ADMIN account can view the audit log. The check
// is intentionally narrow — even other admins shouldn't see it.
const SUPER_ADMIN_EMAIL = "semirfsk@gmail.com";

export function isSuperAdminSession(session: Session | null): boolean {
  if (!session?.user) return false;
  if (session.user.role !== "ADMIN") return false;
  return session.user.email === SUPER_ADMIN_EMAIL;
}

/**
 * Stronger server-side check that also verifies the user is the protected
 * (seeded) super-admin in the database — defends against email collisions or
 * the protected flag being stripped manually.
 */
export async function isSuperAdminFromDb(session: Session | null): Promise<boolean> {
  if (!isSuperAdminSession(session)) return false;
  const user = await db.user.findUnique({
    where: { id: session!.user.id },
    select: { email: true, role: true, protected: true },
  });
  if (!user) return false;
  return (
    user.email === SUPER_ADMIN_EMAIL && user.role === "ADMIN" && user.protected === true
  );
}
