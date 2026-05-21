import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { serverError } from "@/lib/api";
import { canManageNewsletter } from "@/lib/newsletter/access";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
        _count: { select: { comments: { where: { deletedAt: null } } } },
      },
    });
    if (!link || link.deletedAt) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const access = await canManageNewsletter(link.newsletterId, session.user.id, session.user.role);
    if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });

    // Soft delete. We stamp the link and any still-live comments under it with
    // the SAME timestamp inside one transaction. Restore later finds the
    // comments via that timestamp + linkId, so a comment that was deleted on
    // its own earlier (different deletedAt) won't be revived accidentally.
    const now = new Date();
    await db.$transaction([
      db.newsletterPreviewLink.update({ where: { id }, data: { deletedAt: now } }),
      db.newsletterComment.updateMany({
        where: { previewLinkId: id, deletedAt: null },
        data: { deletedAt: now },
      }),
    ]);

    void logActivity({
      actorId: session.user.id,
      action: "DELETED",
      entity: "PREVIEW_LINK",
      entityId: id,
      entityLabel: `${link.newsletter.title}${link.label ? ` — ${link.label}` : ""}`,
      metadata: {
        newsletterId: link.newsletterId,
        commentsDeleted: link._count.comments,
        deletedAt: now.toISOString(),
      },
    });

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
