import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";

export const runtime = "nodejs";

const itemSchema = z.object({
  documentId: z.string().min(1).nullable().optional(),
  title: z.string().min(1).max(200),
  summary: z.string().min(1).max(600),
  buttonText: z.string().min(1).max(60),
});

const patchSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  intro: z.string().min(1).max(1000).optional(),
  items: z.array(itemSchema).length(5).optional(),
});

async function loadOwned(id: string, userId: string) {
  const newsletter = await db.newsletter.findUnique({
    where: { id },
    include: {
      items: { orderBy: { order: "asc" } },
      tonePreset: { select: { id: true, name: true } },
    },
  });
  if (!newsletter) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  if (newsletter.ownerId !== userId)
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { newsletter };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  const r = await loadOwned(id, sessionOrError.user.id);
  if (r.error) return r.error;
  return NextResponse.json({ newsletter: r.newsletter });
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

    if (input.items) {
      const docIds = input.items
        .map((it) => it.documentId)
        .filter((v): v is string => typeof v === "string");
      if (docIds.length > 0) {
        const count = await db.translatedDocument.count({
          where: { id: { in: docIds }, ownerId: session.user.id },
        });
        if (count !== docIds.length) {
          return NextResponse.json(
            { error: "Referenced documents must belong to you." },
            { status: 400 },
          );
        }
      }
    }

    await db.$transaction(async (tx) => {
      await tx.newsletter.update({
        where: { id },
        data: {
          title: input.title,
          intro: input.intro,
        },
      });
      if (input.items) {
        await tx.newsletterItem.deleteMany({ where: { newsletterId: id } });
        await tx.newsletterItem.createMany({
          data: input.items.map((it, idx) => ({
            newsletterId: id,
            order: idx,
            documentId: it.documentId ?? null,
            title: it.title,
            summary: it.summary,
            buttonText: it.buttonText,
          })),
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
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
    await db.newsletter.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
