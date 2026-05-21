import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { serverError } from "@/lib/api";
import { isSuperAdminFromDb } from "@/lib/auth/superAdmin";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const session = await auth();
  if (!(await isSuperAdminFromDb(session))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { commentId } = await params;

  try {
    const comment = await db.newsletterComment.findUnique({
      where: { id: commentId },
      include: {
        newsletter: { select: { id: true, title: true } },
        previewLink: { select: { id: true, deletedAt: true } },
      },
    });
    if (!comment) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (!comment.deletedAt) {
      return NextResponse.json({ error: "Comment is not deleted" }, { status: 409 });
    }
    // If the parent preview link is still soft-deleted, restoring the comment
    // alone would orphan it on a hidden link — refuse so the admin restores the
    // link first (which sweeps the comment back with it).
    if (comment.previewLink?.deletedAt) {
      return NextResponse.json(
        { error: "Restore the preview link first — its comments will come back with it." },
        { status: 409 },
      );
    }

    await db.newsletterComment.update({
      where: { id: commentId },
      data: { deletedAt: null },
    });

    void logActivity({
      actorId: session!.user.id,
      action: "UPDATED",
      entity: "NEWSLETTER_COMMENT",
      entityId: commentId,
      entityLabel: `${comment.newsletter.title} — ${comment.field}`,
      metadata: {
        newsletterId: comment.newsletterId,
        field: comment.field,
        restored: true,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
