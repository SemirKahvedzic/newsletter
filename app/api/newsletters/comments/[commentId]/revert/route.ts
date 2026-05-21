import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { serverError } from "@/lib/api";
import { canManageNewsletter } from "@/lib/newsletter/access";
import { readField, fieldUpdate } from "@/lib/newsletter/commentFields";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { commentId } = await params;

  try {
    const comment = await db.newsletterComment.findUnique({
      where: { id: commentId },
      include: {
        newsletter: {
          select: {
            id: true,
            title: true,
            intro: true,
            introButtonText: true,
            items: { select: { id: true, title: true, summary: true, buttonText: true } },
          },
        },
        applyLogs: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!comment || comment.deletedAt) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const access = await canManageNewsletter(comment.newsletterId, session.user.id, session.user.role);
    if (!access.ok) {
      return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });
    }

    if (comment.status !== "ACCEPTED") {
      return NextResponse.json({ error: `Only accepted comments can be reverted (current: ${comment.status})` }, { status: 409 });
    }

    const log = comment.applyLogs[0];
    if (!log) {
      // ACCEPTED without a suggestion never wrote to the newsletter, so there's
      // nothing automatic to undo — admin must edit manually.
      return NextResponse.json({ error: "This comment did not apply a text change automatically." }, { status: 409 });
    }

    const currentText = readField(comment.newsletter, comment);
    if (currentText === null) {
      return NextResponse.json({ error: "Target field no longer exists" }, { status: 409 });
    }

    // Auto-revert is only safe if the field text still exactly matches what
    // we wrote on accept. If the editor (or another comment) has changed the
    // field since, a blind rollback would clobber their work.
    if (currentText !== log.fieldAfter) {
      return NextResponse.json(
        {
          error: "Field has been edited since this comment was applied — revert manually if needed.",
          modified: true,
        },
        { status: 409 },
      );
    }

    const update = fieldUpdate(comment.field, log.fieldBefore);

    await db.$transaction(async (tx) => {
      if (update.kind === "newsletter") {
        await tx.newsletter.update({ where: { id: comment.newsletterId }, data: update.data });
      } else {
        if (!comment.itemId) throw new Error("itemId missing for item-level field");
        await tx.newsletterItem.update({ where: { id: comment.itemId }, data: update.data });
      }
      await tx.newsletterComment.update({
        where: { id: commentId },
        data: {
          status: "OPEN",
          resolvedById: null,
          resolvedAt: null,
          resolutionNote: null,
        },
      });
    });

    void logActivity({
      actorId: session.user.id,
      action: "UPDATED",
      entity: "NEWSLETTER_COMMENT",
      entityId: commentId,
      entityLabel: `${comment.newsletter.title} — ${comment.field}`,
      metadata: {
        newsletterId: comment.newsletterId,
        field: comment.field,
        applyLogId: log.id,
        reverted: true,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
