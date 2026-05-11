import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";

export const runtime = "nodejs";

const createSchema = z.object({
  filename: z.string().min(1).max(255),
  title: z.string().min(1).max(300),
  originalText: z.string().min(1),
  translatedText: z.string().min(1),
  seoTitle: z.string().nullable().optional(),
  seoDescription: z.string().nullable().optional(),
  abstract: z.string().nullable().optional(),
  tonePresetId: z.string().nullable().optional(),
});

export async function GET() {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  const docs = await db.translatedDocument.findMany({
    where: { ownerId: session.user.id },
    orderBy: { createdAt: "desc" },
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
        filename: input.filename,
        title: input.title,
        originalText: input.originalText,
        translatedText: input.translatedText,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        abstract: input.abstract ?? null,
        originalChars: input.originalText.length,
        translatedChars: input.translatedText.length,
        tonePresetId: input.tonePresetId ?? null,
      },
    });
    return NextResponse.json({ doc: { id: doc.id } }, { status: 201 });
  } catch (err) {
    return badRequest(err);
  }
}
