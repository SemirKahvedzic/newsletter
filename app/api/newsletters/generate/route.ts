import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { generateNewsletterTemplate } from "@/lib/services/claude.service";

export const runtime = "nodejs";
export const maxDuration = 120;

const schema = z.object({
  documentIds: z.array(z.string().min(1)).length(5),
  tonePresetId: z.string().nullable().optional(),
});

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  try {
    const input = schema.parse(await req.json());

    // Translated docs are shared — any document on the platform can be picked.
    const docs = await db.translatedDocument.findMany({
      where: { id: { in: input.documentIds } },
      select: { id: true, title: true, translatedText: true },
    });

    if (docs.length !== 5) {
      return NextResponse.json(
        { error: "One or more documents no longer exist." },
        { status: 400 },
      );
    }

    // Preserve the order the client sent.
    const byId = new Map(docs.map((d) => [d.id, d]));
    const ordered = input.documentIds.map((id) => byId.get(id)!).filter(Boolean);

    const template = await generateNewsletterTemplate({
      articles: ordered.map((d) => ({ title: d.title, body: d.translatedText })),
      tonePresetId: input.tonePresetId ?? null,
    });

    return NextResponse.json({
      template,
      documentIds: ordered.map((d) => d.id),
      titles: ordered.map((d) => d.title),
    });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
