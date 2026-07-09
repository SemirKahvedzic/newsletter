import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

const patchSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  translatedText: z.string().min(1).optional(),
  seoTitle: z.string().nullable().optional(),
  seoDescription: z.string().nullable().optional(),
  abstract: z.string().nullable().optional(),
  newsletterTitle: z.string().nullable().optional(),
  newsletterSummary: z.string().nullable().optional(),
  socialText: z.string().nullable().optional(),
  socialHashtags: z.string().nullable().optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  // Any authenticated user can read shared translated docs.
  const doc = await db.translatedDocument.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      lastEditedBy: { select: { id: true, name: true, email: true } },
    },
  });
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ doc });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    const input = patchSchema.parse(await req.json());

    // Any authenticated user can edit — confirm it still exists.
    const existing = await db.translatedDocument.findUnique({
      where: { id },
      select: { id: true, title: true },
    });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const doc = await db.translatedDocument.update({
      where: { id },
      data: {
        ...input,
        translatedChars:
          input.translatedText !== undefined ? input.translatedText.length : undefined,
        lastEditedById: session.user.id,
      },
    });

    void logActivity({
      actorId: session.user.id,
      action: "UPDATED",
      entity: "TRANSLATED_DOCUMENT",
      entityId: id,
      entityLabel: input.title ?? existing.title,
    });

    return NextResponse.json({ doc });
  } catch (err) {
    return badRequest(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    // Delete is destructive — scope it to the creator or an admin.
    const doc = await db.translatedDocument.findUnique({
      where: { id },
      select: { ownerId: true, title: true },
    });
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (doc.ownerId !== session.user.id && session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await db.translatedDocument.delete({ where: { id } });
    void logActivity({
      actorId: session.user.id,
      action: "DELETED",
      entity: "TRANSLATED_DOCUMENT",
      entityId: id,
      entityLabel: doc.title,
    });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
