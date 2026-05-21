import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { badRequest, serverError } from "@/lib/api";
import { canManageNewsletter } from "@/lib/newsletter/access";
import { notifyCommenterOfResolution } from "@/lib/email/commentNotifications";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

const bodySchema = z.object({
  resolutionNote: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { commentId } = await params;

  try {
    const input = bodySchema.parse(await req.json().catch(() => ({})));

    const comment = await db.newsletterComment.findUnique({
      where: { id: commentId },
      include: {
        author: { select: { email: true } },
        newsletter: { select: { id: true, title: true } },
      },
    });
    if (!comment || comment.deletedAt) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const access = await canManageNewsletter(comment.newsletterId, session.user.id, session.user.role);
    if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });

    if (comment.status !== "OPEN") {
      return NextResponse.json({ error: `Comment is already ${comment.status}` }, { status: 409 });
    }

    await db.newsletterComment.update({
      where: { id: commentId },
      data: {
        status: "REJECTED",
        resolvedById: session.user.id,
        resolvedAt: new Date(),
        resolutionNote: input.resolutionNote ?? null,
      },
    });

    void logActivity({
      actorId: session.user.id,
      action: "REJECTED",
      entity: "NEWSLETTER_COMMENT",
      entityId: commentId,
      entityLabel: `${comment.newsletter.title} — ${comment.field}`,
      metadata: { newsletterId: comment.newsletterId, field: comment.field },
    });

    const recipientEmail = comment.guestEmail ?? (comment.author?.email ?? null);
    if (recipientEmail) {
      notifyCommenterOfResolution({
        to: recipientEmail,
        newsletterTitle: comment.newsletter.title,
        selectedText: comment.selectedText || "[image]",
        body: comment.body,
        resolution: "REJECTED",
        resolutionNote: input.resolutionNote ?? null,
        resolverName: session.user.name ?? session.user.email,
      }).catch(() => {});
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
