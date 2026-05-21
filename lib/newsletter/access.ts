import { db } from "@/lib/db";
import type { Role } from "@prisma/client";

/**
 * Newsletters are collaboratively managed — any authenticated team member can
 * touch the review surface (comments + preview links). We only need to confirm
 * the target newsletter still exists. `userId` / `role` are accepted so call
 * sites don't have to change, but they are no longer used to gate access.
 */
export async function canManageNewsletter(
  newsletterId: string,
  _userId: string,
  _role: Role,
): Promise<{ ok: true; ownerId: string } | { ok: false; reason: "not_found" | "forbidden" }> {
  const newsletter = await db.newsletter.findUnique({
    where: { id: newsletterId },
    select: { ownerId: true },
  });
  if (!newsletter) return { ok: false, reason: "not_found" };
  return { ok: true, ownerId: newsletter.ownerId };
}

/**
 * Validate a preview-link token. Returns the link + newsletterId if valid,
 * or a reason code if the token is unknown, revoked, or expired.
 */
export async function resolvePreviewToken(token: string) {
  if (!token || token.length < 16) return { ok: false as const, reason: "invalid" as const };
  const link = await db.newsletterPreviewLink.findUnique({
    where: { token },
    select: {
      id: true,
      newsletterId: true,
      label: true,
      expiresAt: true,
      revokedAt: true,
      deletedAt: true,
    },
  });
  if (!link) return { ok: false as const, reason: "invalid" as const };
  // Soft-deleted links are indistinguishable from missing for callers — same
  // 404 surface to anyone holding the token.
  if (link.deletedAt) return { ok: false as const, reason: "invalid" as const };
  if (link.revokedAt) return { ok: false as const, reason: "revoked" as const };
  if (link.expiresAt && link.expiresAt < new Date()) return { ok: false as const, reason: "expired" as const };
  return { ok: true as const, link };
}
