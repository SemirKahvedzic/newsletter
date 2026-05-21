import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { badRequest, serverError } from "@/lib/api";
import { canManageNewsletter, resolvePreviewToken } from "@/lib/newsletter/access";
import { notifyAdminsOfNewComment } from "@/lib/email/commentNotifications";
import { logActivity } from "@/lib/activity/log";
import { CommentField } from "@prisma/client";

export const runtime = "nodejs";

const IMAGE_FIELDS: CommentField[] = [CommentField.HERO_IMAGE, CommentField.ITEM_IMAGE];
const isImageField = (f: CommentField) => IMAGE_FIELDS.includes(f);

const createSchema = z
  .object({
    itemId: z.string().min(1).nullable().optional(),
    field: z.nativeEnum(CommentField),
    // Image comments have no text anchor, so selectedText is optional for them.
    selectedText: z.string().max(2000).optional(),
    contextBefore: z.string().max(120).optional(),
    contextAfter: z.string().max(120).optional(),
    body: z.string().min(1).max(5000),
    suggestedText: z.string().max(5000).nullable().optional(),
    guestName: z.string().min(1).max(120).optional(),
    guestEmail: z.string().email().max(200).optional(),
    previewToken: z.string().min(16).max(120).optional(),
  })
  .refine(
    (v) => isImageField(v.field) || (v.selectedText !== undefined && v.selectedText.length > 0),
    { message: "selectedText is required for text fields", path: ["selectedText"] },
  )
  .refine(
    // Item-scoped fields (everything except INTRO* and HERO_IMAGE) need an itemId.
    (v) => v.field === "INTRO" || v.field === "INTRO_BUTTON_TEXT" || v.field === "HERO_IMAGE" || !!v.itemId,
    { message: "itemId is required for this field", path: ["itemId"] },
  );

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: newsletterId } = await params;

  try {
    const input = createSchema.parse(await req.json());

    // Verify the newsletter exists and the target item (if any) belongs to it.
    const newsletter = await db.newsletter.findUnique({
      where: { id: newsletterId },
      select: {
        id: true,
        title: true,
        items: { select: { id: true } },
      },
    });
    if (!newsletter) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (input.itemId && !newsletter.items.some((it) => it.id === input.itemId)) {
      return NextResponse.json({ error: "Item does not belong to this newsletter" }, { status: 400 });
    }

    // Identity + provenance are independent:
    //   - authorId is set if a session is present
    //   - previewLinkId is set whenever a valid previewToken accompanies the
    //     request, even for signed-in admins testing their own preview link
    //     (otherwise link comment counts always show 0 for admin-authored
    //     comments)
    // At least one of session or previewToken must be supplied.
    const session = await auth();
    let authorId: string | null = null;
    let previewLinkId: string | null = null;
    let commenterName = "";

    if (input.previewToken) {
      const resolved = await resolvePreviewToken(input.previewToken);
      if (!resolved.ok || resolved.link.newsletterId !== newsletterId) {
        return NextResponse.json({ error: "Invalid preview link" }, { status: 401 });
      }
      previewLinkId = resolved.link.id;
    }

    if (session?.user) {
      authorId = session.user.id;
      commenterName = session.user.name ?? session.user.email;
    } else {
      if (!previewLinkId || !input.guestName) {
        return NextResponse.json(
          { error: "Sign in or provide previewToken and guestName" },
          { status: 401 },
        );
      }
      commenterName = input.guestName;
    }

    // Issue an edit token whenever the comment came in through a preview link —
    // including admin sessions that happen to be browsing the same preview URL.
    // The preview UI relies on the token for its Edit affordance; if we omitted
    // it for signed-in users, admins testing their own link couldn't edit
    // their own typos through that surface. Dashboard-originated comments
    // (no previewLinkId) still skip the token since admins edit via session
    // there.
    const editToken = previewLinkId ? randomBytes(24).toString("base64url") : null;

    const comment = await db.newsletterComment.create({
      data: {
        newsletterId,
        itemId: input.itemId ?? null,
        field: input.field,
        // Empty string for image comments — column is non-null in the schema.
        selectedText: input.selectedText ?? "",
        contextBefore: input.contextBefore ?? null,
        contextAfter: input.contextAfter ?? null,
        body: input.body,
        // Image comments can't be auto-applied, so strip any suggestion.
        suggestedText: isImageField(input.field) ? null : (input.suggestedText ?? null),
        authorId,
        guestName: authorId ? null : input.guestName,
        guestEmail: authorId ? null : (input.guestEmail ?? null),
        previewLinkId,
        editToken,
      },
      select: {
        id: true,
        field: true,
        itemId: true,
        selectedText: true,
        body: true,
        suggestedText: true,
        status: true,
        guestName: true,
        guestEmail: true,
        createdAt: true,
      },
    });

    void logActivity({
      actorId: authorId,
      guestName: authorId ? null : commenterName,
      action: "CREATED",
      entity: "NEWSLETTER_COMMENT",
      entityId: comment.id,
      entityLabel: `${newsletter.title} — ${input.field}`,
      metadata: {
        newsletterId,
        field: input.field,
        itemId: input.itemId ?? null,
        previewLinkId,
      },
    });

    // Fire-and-forget notification — don't block the response on email delivery.
    notifyAdminsOfNewComment({
      newsletterId,
      newsletterTitle: newsletter.title,
      commenterName,
      // For image comments there's no text anchor; use a placeholder so the email reads naturally.
      selectedText: isImageField(input.field) ? "[image]" : (input.selectedText ?? ""),
      body: input.body,
      suggestedText: input.suggestedText ?? null,
    }).catch(() => {
      // sendEmail already logs; swallow to avoid unhandled rejection
    });

    // editToken goes back to the client once (and only here) so it can be
    // stashed in localStorage for later edits.
    return NextResponse.json({ comment, editToken }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: newsletterId } = await params;
  const access = await canManageNewsletter(newsletterId, session.user.id, session.user.role);
  if (!access.ok) {
    const status = access.reason === "not_found" ? 404 : 403;
    return NextResponse.json({ error: access.reason }, { status });
  }

  const comments = await db.newsletterComment.findMany({
    where: { newsletterId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      itemId: true,
      field: true,
      selectedText: true,
      contextBefore: true,
      contextAfter: true,
      body: true,
      suggestedText: true,
      status: true,
      guestName: true,
      guestEmail: true,
      author: { select: { id: true, name: true, email: true } },
      previewLink: { select: { id: true, label: true } },
      resolvedBy: { select: { id: true, name: true, email: true } },
      resolvedAt: true,
      resolutionNote: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ comments });
}
