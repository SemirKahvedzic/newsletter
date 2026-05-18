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

const createSchema = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().max(120).nullable().optional(),
  heroImageUrl: z.string().url().max(2000).nullable().optional(),
  intro: z.string().min(1).max(2000),
  introButtonText: z.string().max(60).nullable().optional(),
  introButtonUrl: z.string().url().max(2000).nullable().optional(),
  featuredImageUrl: z.string().url().max(2000).nullable().optional(),
  featuredTitle: z.string().max(200).nullable().optional(),
  featuredBody: z.string().max(2000).nullable().optional(),
  featuredButtonText: z.string().max(60).nullable().optional(),
  featuredLinkUrl: z.string().url().max(2000).nullable().optional(),
  footerHtml: z.string().max(50_000).nullable().optional(),
  tonePresetId: z.string().nullable().optional(),
  items: z.array(itemSchema).length(5),
});

export async function GET() {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  // Collaborative workflow — every authenticated user sees every newsletter.
  const newsletters = await db.newsletter.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      intro: true,
      ownerId: true,
      owner: { select: { name: true, email: true } },
      lastEditedBy: { select: { name: true, email: true } },
      createdAt: true,
      updatedAt: true,
      items: { select: { id: true }, orderBy: { order: "asc" } },
      tonePreset: { select: { name: true } },
    },
  });

  return NextResponse.json({ newsletters });
}

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const input = createSchema.parse(await req.json());

    // Confirm referenced docs exist (they can belong to any team member —
    // newsletters are collaborative).
    const docIds = input.items
      .map((it) => it.documentId)
      .filter((id): id is string => typeof id === "string");
    if (docIds.length > 0) {
      const count = await db.translatedDocument.count({ where: { id: { in: docIds } } });
      if (count !== docIds.length) {
        return NextResponse.json(
          { error: "One or more referenced documents no longer exist." },
          { status: 400 },
        );
      }
    }

    const newsletter = await db.newsletter.create({
      data: {
        ownerId: session.user.id,
        lastEditedById: session.user.id,
        title: input.title,
        subtitle: input.subtitle ?? null,
        heroImageUrl: input.heroImageUrl ?? null,
        intro: input.intro,
        introButtonText: input.introButtonText ?? null,
        introButtonUrl: input.introButtonUrl ?? null,
        featuredImageUrl: input.featuredImageUrl ?? null,
        featuredTitle: input.featuredTitle ?? null,
        featuredBody: input.featuredBody ?? null,
        featuredButtonText: input.featuredButtonText ?? null,
        featuredLinkUrl: input.featuredLinkUrl ?? null,
        footerHtml: input.footerHtml ?? null,
        tonePresetId: input.tonePresetId ?? null,
        items: {
          create: input.items.map((it, idx) => ({
            order: idx,
            documentId: it.documentId ?? null,
            title: it.title,
            summary: it.summary,
            buttonText: it.buttonText,
            imageUrl: it.imageUrl ?? null,
            linkUrl: it.linkUrl ?? null,
          })),
        },
      },
      select: { id: true },
    });

    void logActivity({
      actorId: session.user.id,
      action: "CREATED",
      entity: "NEWSLETTER",
      entityId: newsletter.id,
      entityLabel: input.title,
    });

    return NextResponse.json({ newsletter }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
