import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";

export const runtime = "nodejs";

const patchSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  translatedText: z.string().min(1).optional(),
  seoTitle: z.string().nullable().optional(),
  seoDescription: z.string().nullable().optional(),
  abstract: z.string().nullable().optional(),
});

async function loadOwned(id: string, userId: string) {
  const doc = await db.translatedDocument.findUnique({ where: { id } });
  if (!doc) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  if (doc.ownerId !== userId) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { doc };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  const r = await loadOwned(id, session.user.id);
  if (r.error) return r.error;
  return NextResponse.json({ doc: r.doc });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    const input = patchSchema.parse(await req.json());
    const r = await loadOwned(id, session.user.id);
    if (r.error) return r.error;

    const doc = await db.translatedDocument.update({
      where: { id },
      data: {
        ...input,
        translatedChars:
          input.translatedText !== undefined ? input.translatedText.length : undefined,
      },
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
    const r = await loadOwned(id, session.user.id);
    if (r.error) return r.error;
    await db.translatedDocument.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
