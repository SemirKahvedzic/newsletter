import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { badRequest, serverError } from "@/lib/api";
import { canManageNewsletter } from "@/lib/newsletter/access";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

const patchSchema = z.object({
  body: z.string().min(1).max(5000),
  suggestedText: z.string().max(5000).nullable().optional(),
  editToken: z.string().min(16).max(120),
});

function constantTimeEqual(a: string, b: string): boolean {
  // timingSafeEqual requires equal-length buffers — length mismatch is itself
  // already not-equal, but we still pad to a fixed length to avoid leaking
  // even that bit via timing.
  const len = Math.max(a.length, b.length, 1);
  const ab = Buffer.alloc(len, 0);
  const bb = Buffer.alloc(len, 0);
  ab.write(a);
  bb.write(b);
  return timingSafeEqual(ab, bb) && a.length === b.length;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const { commentId } = await params;
  try {
    const input = patchSchema.parse(await req.json());

    const comment = await db.newsletterComment.findUnique({
      where: { id: commentId },
      include: { newsletter: { select: { id: true, title: true } } },
    });
    if (!comment || comment.deletedAt) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (!comment.editToken || !constantTimeEqual(input.editToken, comment.editToken)) {
      // Same surface as "not found" so a brute-forcer can't probe IDs.
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (comment.status !== "OPEN") {
      return NextResponse.json(
        { error: `Cannot edit a ${comment.status.toLowerCase()} comment.` },
        { status: 409 },
      );
    }

    const isImageField = comment.field === "HERO_IMAGE" || comment.field === "ITEM_IMAGE";

    await db.newsletterComment.update({
      where: { id: commentId },
      data: {
        body: input.body,
        // Image comments can't be auto-applied, so we ignore any suggestion.
        suggestedText: isImageField ? null : (input.suggestedText ?? null),
      },
    });

    void logActivity({
      actorId: null,
      guestName: comment.guestName,
      action: "UPDATED",
      entity: "NEWSLETTER_COMMENT",
      entityId: commentId,
      entityLabel: `${comment.newsletter.title} — ${comment.field}`,
      metadata: {
        newsletterId: comment.newsletterId,
        field: comment.field,
        editedByGuest: true,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { commentId } = await params;

  try {
    const comment = await db.newsletterComment.findUnique({
      where: { id: commentId },
      include: { newsletter: { select: { id: true, title: true } } },
    });
    if (!comment || comment.deletedAt) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const access = await canManageNewsletter(comment.newsletterId, session.user.id, session.user.role);
    if (!access.ok) {
      return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });
    }

    // Soft delete — kept in storage so a super-admin can restore from logs.
    await db.newsletterComment.update({
      where: { id: commentId },
      data: { deletedAt: new Date() },
    });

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
