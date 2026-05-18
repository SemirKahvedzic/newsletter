import { db } from "@/lib/db";
import type { Role } from "@prisma/client";

/**
 * A user can manage a newsletter's review surface (comments + preview links)
 * if they are the owner OR they have role ADMIN.
 */
export async function canManageNewsletter(
  newsletterId: string,
  userId: string,
  role: Role,
): Promise<{ ok: true; ownerId: string } | { ok: false; reason: "not_found" | "forbidden" }> {
  const newsletter = await db.newsletter.findUnique({
    where: { id: newsletterId },
    select: { ownerId: true },
  });
  if (!newsletter) return { ok: false, reason: "not_found" };
  if (role === "ADMIN" || newsletter.ownerId === userId) {
    return { ok: true, ownerId: newsletter.ownerId };
  }
  return { ok: false, reason: "forbidden" };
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
    },
  });
  if (!link) return { ok: false as const, reason: "invalid" as const };
  if (link.revokedAt) return { ok: false as const, reason: "revoked" as const };
  if (link.expiresAt && link.expiresAt < new Date()) return { ok: false as const, reason: "expired" as const };
  return { ok: true as const, link };
}
