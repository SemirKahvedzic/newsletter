import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { badRequest, serverError } from "@/lib/api";
import { canManageNewsletter } from "@/lib/newsletter/access";
import { applyComment } from "@/lib/newsletter/applyComment";
import { readField, fieldUpdate, isItemField } from "@/lib/newsletter/commentFields";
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
        newsletter: {
          select: {
            id: true,
            title: true,
            intro: true,
            introButtonText: true,
            items: { select: { id: true, title: true, summary: true, buttonText: true } },
          },
        },
      },
    });
    if (!comment || comment.deletedAt) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const access = await canManageNewsletter(comment.newsletterId, session.user.id, session.user.role);
    if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });

    if (comment.status !== "OPEN") {
      return NextResponse.json({ error: `Comment is already ${comment.status}` }, { status: 409 });
    }

    // If there is a suggestedText, perform deterministic replace inside a transaction.
    // If no suggestedText, accept simply closes the comment (admin will edit manually).
    if (comment.suggestedText) {
      const fieldText = readField(comment.newsletter, comment);
      if (fieldText === null) {
        await db.newsletterComment.update({
          where: { id: commentId },
          data: { status: "STALE", resolvedById: session.user.id, resolvedAt: new Date() },
        });
        return NextResponse.json({ error: "Target field no longer exists", staled: true }, { status: 409 });
      }

      const result = applyComment({
        fieldText,
        selectedText: comment.selectedText,
        contextBefore: comment.contextBefore,
        contextAfter: comment.contextAfter,
        suggestedText: comment.suggestedText,
      });

      if (!result.ok) {
        await db.newsletterComment.update({
          where: { id: commentId },
          data: { status: "STALE", resolvedById: session.user.id, resolvedAt: new Date() },
        });
        return NextResponse.json({ error: `Cannot apply: ${result.reason}`, staled: true }, { status: 409 });
      }

      const update = fieldUpdate(comment.field, result.after);

      await db.$transaction(async (tx) => {
        if (update.kind === "newsletter") {
          await tx.newsletter.update({ where: { id: comment.newsletterId }, data: update.data });
        } else {
          if (!comment.itemId) throw new Error("itemId missing for item-level field");
          await tx.newsletterItem.update({ where: { id: comment.itemId }, data: update.data });
        }
        await tx.newsletterCommentApplyLog.create({
          data: {
            commentId,
            field: comment.field,
            itemId: isItemField(comment.field) ? comment.itemId : null,
            fieldBefore: result.before,
            fieldAfter: result.after,
            appliedById: session.user.id,
          },
        });
        await tx.newsletterComment.update({
          where: { id: commentId },
          data: {
            status: "ACCEPTED",
            resolvedById: session.user.id,
            resolvedAt: new Date(),
            resolutionNote: input.resolutionNote ?? null,
          },
        });
      });
    } else {
      await db.newsletterComment.update({
        where: { id: commentId },
        data: {
          status: "ACCEPTED",
          resolvedById: session.user.id,
          resolvedAt: new Date(),
          resolutionNote: input.resolutionNote ?? null,
        },
      });
    }

    void logActivity({
      actorId: session.user.id,
      action: "ACCEPTED",
      entity: "NEWSLETTER_COMMENT",
      entityId: commentId,
      entityLabel: `${comment.newsletter.title} — ${comment.field}`,
      metadata: {
        newsletterId: comment.newsletterId,
        field: comment.field,
        appliedSuggestion: Boolean(comment.suggestedText),
      },
    });

    // Email the commenter (guest or registered) about the resolution.
    const recipientEmail = comment.guestEmail ?? (comment.author?.email ?? null);
    if (recipientEmail) {
      notifyCommenterOfResolution({
        to: recipientEmail,
        newsletterTitle: comment.newsletter.title,
        selectedText: comment.selectedText || "[image]",
        body: comment.body,
        resolution: "ACCEPTED",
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
