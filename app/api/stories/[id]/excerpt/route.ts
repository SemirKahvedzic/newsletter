import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requirePermission, serverError } from "@/lib/api";
import { generateExcerpt } from "@/lib/services/claude.service";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("story:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const locale: "it" | "en" = body.locale === "it" ? "it" : "en";

  const story = await db.story.findUniqueOrThrow({ where: { id } });
  const sourceBody = locale === "it" ? story.bodyIt : story.bodyEn;
  if (!sourceBody) return NextResponse.json({ error: "Missing body for locale" }, { status: 400 });

  try {
    const excerpt = await generateExcerpt({
      storyId: id,
      locale,
      titleEn: story.titleEn ?? undefined,
      body: sourceBody,
      tonePresetId: story.tonePresetId,
    });

    const updated = await db.story.update({
      where: { id },
      data: locale === "it" ? { excerptIt: excerpt } : { excerptEn: excerpt },
    });

    return NextResponse.json({ story: updated, excerpt });
  } catch (err) {
    return serverError(err);
  }
}
