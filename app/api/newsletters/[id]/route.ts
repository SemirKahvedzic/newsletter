import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

const itemSchema = z.object({
  documentId: z.string().min(1).nullable().optional(),
  title: z.string().min(1).max(200),
  summary: z.string().min(1).max(1500),
  buttonText: z.string().min(1).max(60),
  imageUrl: z.string().url().max(2000).nullable().optional(),
  linkUrl: z.string().url().max(2000).nullable().optional(),
});

const patchSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  subtitle: z.string().max(120).nullable().optional(),
  heroImageUrl: z.string().url().max(2000).nullable().optional(),
  intro: z.string().min(1).max(2000).optional(),
  introButtonText: z.string().max(60).nullable().optional(),
  introButtonUrl: z.string().url().max(2000).nullable().optional(),
  featuredImageUrl: z.string().url().max(2000).nullable().optional(),
  featuredTitle: z.string().max(200).nullable().optional(),
  featuredBody: z.string().max(2000).nullable().optional(),
  featuredButtonText: z.string().max(60).nullable().optional(),
  featuredLinkUrl: z.string().url().max(2000).nullable().optional(),
  footerHtml: z.string().max(50_000).nullable().optional(),
  items: z.array(itemSchema).length(5).optional(),
});

async function loadNewsletter(id: string) {
  const newsletter = await db.newsletter.findUnique({
    where: { id },
    include: {
      items: { orderBy: { order: "asc" } },
      tonePreset: { select: { id: true, name: true } },
      owner: { select: { id: true, name: true, email: true } },
      lastEditedBy: { select: { id: true, name: true, email: true } },
    },
  });
  if (!newsletter) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  return { newsletter };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  // Any authenticated user can view a newsletter (shared editing workflow).
  const r = await loadNewsletter(id);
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

    // Any authenticated user can edit. Confirm the newsletter still exists.
    const existing = await db.newsletter.findUnique({ where: { id }, select: { id: true, title: true } });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (input.items) {
      // Referenced docs can belong to anyone (collaborative editing) — just
      // confirm they still exist so we don't silently orphan items.
      const docIds = input.items
        .map((it) => it.documentId)
        .filter((v): v is string => typeof v === "string");
      if (docIds.length > 0) {
        const count = await db.translatedDocument.count({ where: { id: { in: docIds } } });
        if (count !== docIds.length) {
          return NextResponse.json(
            { error: "One or more referenced documents no longer exist." },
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
          subtitle: input.subtitle,
          heroImageUrl: input.heroImageUrl,
          intro: input.intro,
          introButtonText: input.introButtonText,
          introButtonUrl: input.introButtonUrl,
          featuredImageUrl: input.featuredImageUrl,
          featuredTitle: input.featuredTitle,
          featuredBody: input.featuredBody,
          featuredButtonText: input.featuredButtonText,
          featuredLinkUrl: input.featuredLinkUrl,
          footerHtml: input.footerHtml,
          lastEditedById: session.user.id,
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
            imageUrl: it.imageUrl ?? null,
            linkUrl: it.linkUrl ?? null,
          })),
        });
      }
    });

    void logActivity({
      actorId: session.user.id,
      action: "UPDATED",
      entity: "NEWSLETTER",
      entityId: id,
      entityLabel: input.title ?? existing.title,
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
    // Delete is destructive — keep it scoped to creator or admin.
    const newsletter = await db.newsletter.findUnique({
      where: { id },
      select: { ownerId: true, title: true },
    });
    if (!newsletter) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (newsletter.ownerId !== session.user.id && session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await db.newsletter.delete({ where: { id } });
    void logActivity({
      actorId: session.user.id,
      action: "DELETED",
      entity: "NEWSLETTER",
      entityId: id,
      entityLabel: newsletter.title,
    });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
