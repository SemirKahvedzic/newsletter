import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { badRequest, serverError } from "@/lib/api";
import { canManageNewsletter, resolvePreviewToken } from "@/lib/newsletter/access";
import { notifyAdminsOfNewComment } from "@/lib/email/commentNotifications";
import { CommentField } from "@prisma/client";

export const runtime = "nodejs";

const createSchema = z
  .object({
    itemId: z.string().min(1).nullable().optional(),
    field: z.nativeEnum(CommentField),
    selectedText: z.string().min(1).max(2000),
    contextBefore: z.string().max(120).optional(),
    contextAfter: z.string().max(120).optional(),
    body: z.string().min(1).max(5000),
    suggestedText: z.string().max(5000).nullable().optional(),
    guestName: z.string().min(1).max(120).optional(),
    guestEmail: z.string().email().max(200).optional(),
    previewToken: z.string().min(16).max(120).optional(),
  })
  .refine(
    (v) => v.field === "INTRO" || !!v.itemId,
    { message: "itemId is required for non-INTRO fields", path: ["itemId"] },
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

    // Caller identifies in one of two ways:
    //   1) Logged-in session — authorId is set
    //   2) Valid previewToken + guestName — guest comment
    const session = await auth();
    let authorId: string | null = null;
    let previewLinkId: string | null = null;
    let commenterName = "";

    if (session?.user) {
      authorId = session.user.id;
      commenterName = session.user.name ?? session.user.email;
    } else {
      if (!input.previewToken || !input.guestName) {
        return NextResponse.json(
          { error: "Sign in or provide previewToken and guestName" },
          { status: 401 },
        );
      }
      const resolved = await resolvePreviewToken(input.previewToken);
      if (!resolved.ok || resolved.link.newsletterId !== newsletterId) {
        return NextResponse.json({ error: "Invalid preview link" }, { status: 401 });
      }
      previewLinkId = resolved.link.id;
      commenterName = input.guestName;
    }

    const comment = await db.newsletterComment.create({
      data: {
        newsletterId,
        itemId: input.itemId ?? null,
        field: input.field,
        selectedText: input.selectedText,
        contextBefore: input.contextBefore ?? null,
        contextAfter: input.contextAfter ?? null,
        body: input.body,
        suggestedText: input.suggestedText ?? null,
        authorId,
        guestName: authorId ? null : input.guestName,
        guestEmail: authorId ? null : (input.guestEmail ?? null),
        previewLinkId,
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

    // Fire-and-forget notification — don't block the response on email delivery.
    notifyAdminsOfNewComment({
      newsletterId,
      newsletterTitle: newsletter.title,
      commenterName,
      selectedText: input.selectedText,
      body: input.body,
      suggestedText: input.suggestedText ?? null,
    }).catch(() => {
      // sendEmail already logs; swallow to avoid unhandled rejection
    });

    return NextResponse.json({ comment }, { status: 201 });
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
    where: { newsletterId },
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
