import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { generateSocialText } from "@/lib/services/claude.service";

export const runtime = "nodejs";
export const maxDuration = 60;

// Regenerate the unified social caption. Two callers:
//  - Translate page sends { titleEn, bodyEn } (possibly unsaved edits).
//  - Social page sends { documentId } and the body is loaded server-side.
// Neither persists here — the Translate page saves via its own flow; the
// Social page keeps the regenerated copy in its editor until the user saves.
const schema = z.object({
  documentId: z.string().min(1).optional(),
  titleEn: z.string().optional(),
  bodyEn: z.string().optional(),
  tonePresetId: z.string().nullable().optional(),
});

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  try {
    const input = schema.parse(await req.json());

    let title = input.titleEn ?? "";
    let body = input.bodyEn ?? "";

    if (input.documentId) {
      const doc = await db.translatedDocument.findUnique({
        where: { id: input.documentId },
        select: { title: true, translatedText: true },
      });
      if (!doc) {
        return NextResponse.json({ error: "Document not found." }, { status: 404 });
      }
      title = doc.title;
      body = doc.translatedText;
    }

    if (body.trim().length < 20) {
      return NextResponse.json(
        { error: "Not enough text to generate a social caption." },
        { status: 400 }
      );
    }

    const social = await generateSocialText({
      title,
      body,
      tonePresetId: input.tonePresetId ?? null,
    });
    return NextResponse.json({ social });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
