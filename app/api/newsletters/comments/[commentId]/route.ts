import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { serverError } from "@/lib/api";
import { canManageNewsletter } from "@/lib/newsletter/access";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { commentId } = await params;

  try {
    const comment = await db.newsletterComment.findUnique({
      where: { id: commentId },
      include: { newsletter: { select: { id: true, title: true } } },
    });
    if (!comment) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const access = await canManageNewsletter(comment.newsletterId, session.user.id, session.user.role);
    if (!access.ok) {
      return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });
    }

    await db.newsletterComment.delete({ where: { id: commentId } });

    void logActivity({
      actorId: session.user.id,
      action: "DELETED",
      entity: "NEWSLETTER_COMMENT",
      entityId: commentId,
      entityLabel: `${comment.newsletter.title} — ${comment.field}`,
      metadata: { newsletterId: comment.newsletterId, field: comment.field, status: comment.status },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
