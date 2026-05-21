import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { serverError } from "@/lib/api";
import { isSuperAdminFromDb } from "@/lib/auth/superAdmin";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!(await isSuperAdminFromDb(session))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  try {
    const link = await db.newsletterPreviewLink.findUnique({
      where: { id },
      select: {
        id: true,
        newsletterId: true,
        label: true,
        deletedAt: true,
        newsletter: { select: { title: true } },
      },
    });
    if (!link) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (!link.deletedAt) {
      return NextResponse.json({ error: "Link is not deleted" }, { status: 409 });
    }

    // Revive the link and only the comments that were swept along with it
    // (same deletedAt timestamp). Comments deleted on their own earlier or
    // later have a different timestamp and stay deleted.
    const deletedAt = link.deletedAt;
    const result = await db.$transaction(async (tx) => {
      await tx.newsletterPreviewLink.update({
        where: { id },
        data: { deletedAt: null },
      });
      const restored = await tx.newsletterComment.updateMany({
        where: { previewLinkId: id, deletedAt },
        data: { deletedAt: null },
      });
      return restored.count;
    });

    void logActivity({
      actorId: session!.user.id,
      action: "UPDATED",
      entity: "PREVIEW_LINK",
      entityId: id,
      entityLabel: `${link.newsletter.title}${link.label ? ` — ${link.label}` : ""}`,
      metadata: {
        newsletterId: link.newsletterId,
        restored: true,
        commentsRestored: result,
      },
    });

    return NextResponse.json({ ok: true, commentsRestored: result });
  } catch (err) {
    return serverError(err);
  }
}
