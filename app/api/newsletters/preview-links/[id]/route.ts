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
        newsletter: { select: { title: true } },
        _count: { select: { comments: true } },
      },
    });
    if (!link) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const access = await canManageNewsletter(link.newsletterId, session.user.id, session.user.role);
    if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });

    // Hard delete the link. Associated comments cascade away via the FK,
    // which is the contract the editor expects: "delete the link, the
    // feedback that came in through it goes with it."
    await db.newsletterPreviewLink.delete({ where: { id } });

    void logActivity({
      actorId: session.user.id,
      action: "DELETED",
      entity: "PREVIEW_LINK",
      entityId: id,
      entityLabel: `${link.newsletter.title}${link.label ? ` — ${link.label}` : ""}`,
      metadata: {
        newsletterId: link.newsletterId,
        commentsDeleted: link._count.comments,
      },
    });

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
