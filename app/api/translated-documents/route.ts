import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest } from "@/lib/api";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

const createSchema = z.object({
  filename: z.string().min(1).max(255),
  title: z.string().min(1).max(300),
  originalText: z.string().min(1),
  translatedText: z.string().min(1),
  seoTitle: z.string().nullable().optional(),
  seoDescription: z.string().nullable().optional(),
  abstract: z.string().nullable().optional(),
  newsletterTitle: z.string().nullable().optional(),
  newsletterSummary: z.string().nullable().optional(),
  socialText: z.string().nullable().optional(),
  socialHashtags: z.string().nullable().optional(),
  tonePresetId: z.string().nullable().optional(),
});

export async function GET() {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  // Translated documents are shared across the team.
  const docs = await db.translatedDocument.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      filename: true,
      title: true,
      seoTitle: true,
      seoDescription: true,
      abstract: true,
      originalChars: true,
      translatedChars: true,
      createdAt: true,
      updatedAt: true,
      owner: { select: { name: true, email: true } },
      lastEditedBy: { select: { name: true, email: true } },
      tonePreset: { select: { name: true } },
    },
  });

  return NextResponse.json({ docs });
}

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const input = createSchema.parse(await req.json());
    const doc = await db.translatedDocument.create({
      data: {
        ownerId: session.user.id,
        lastEditedById: session.user.id,
        filename: input.filename,
        title: input.title,
        originalText: input.originalText,
        translatedText: input.translatedText,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        abstract: input.abstract ?? null,
        newsletterTitle: input.newsletterTitle ?? null,
        newsletterSummary: input.newsletterSummary ?? null,
        socialText: input.socialText ?? null,
        socialHashtags: input.socialHashtags ?? null,
        originalChars: input.originalText.length,
        translatedChars: input.translatedText.length,
        tonePresetId: input.tonePresetId ?? null,
      },
    });

    void logActivity({
      actorId: session.user.id,
      action: "CREATED",
      entity: "TRANSLATED_DOCUMENT",
      entityId: doc.id,
      entityLabel: input.title,
      metadata: { filename: input.filename },
    });

    return NextResponse.json({ doc: { id: doc.id } }, { status: 201 });
  } catch (err) {
    return badRequest(err);
  }
}
