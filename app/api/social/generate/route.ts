import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { generateSocialPosts } from "@/lib/services/claude.service";

export const runtime = "nodejs";
export const maxDuration = 120;

const platformEnum = z.enum(["linkedin", "instagram", "facebook"]);

const schema = z.object({
  documentId: z.string().min(1),
  platforms: z.array(platformEnum).min(1),
  tonePresetId: z.string().nullable().optional(),
});

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const input = schema.parse(await req.json());

    const doc = await db.translatedDocument.findUnique({
      where: { id: input.documentId },
      select: { id: true, title: true, translatedText: true, ownerId: true },
    });
    if (!doc || doc.ownerId !== session.user.id) {
      return NextResponse.json({ error: "Document not found or not yours." }, { status: 404 });
    }

    const platforms = Array.from(new Set(input.platforms));
    const posts = await generateSocialPosts({
      title: doc.title,
      body: doc.translatedText,
      platforms,
      tonePresetId: input.tonePresetId ?? null,
    });

    return NextResponse.json({
      posts,
      documentId: doc.id,
      sourceTitle: doc.title,
    });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
