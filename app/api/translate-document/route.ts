import { NextResponse, type NextRequest } from "next/server";
import { requireSession, serverError } from "@/lib/api";
import { extractText, SUPPORTED_EXTENSIONS } from "@/lib/services/document.service";
import { translateDocument, generateSeoMeta, generateSocialText } from "@/lib/services/claude.service";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  try {
    const form = await req.formData();
    const file = form.get("file");
    const tonePresetId = (form.get("tonePresetId") as string | null) || null;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File too large (max 10MB)" }, { status: 413 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "File is empty" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const originalText = await extractText({
      buffer,
      mime: file.type,
      filename: file.name,
    });

    if (originalText.length < 20) {
      return NextResponse.json(
        { error: `Could not extract enough text from "${file.name}". Allowed types: ${SUPPORTED_EXTENSIONS}.` },
        { status: 400 }
      );
    }

    logger.info({ filename: file.name, chars: originalText.length }, "translate-doc: starting");
    const translatedText = await translateDocument({ bodyIt: originalText, tonePresetId });

    // Derive a headline candidate from the translated text so SEO has a hook
    const firstLine = translatedText.split("\n").find((l) => l.trim().length > 0)?.trim() ?? "";
    const titleEn = firstLine && firstLine.length <= 140 ? firstLine : undefined;

    // Generate SEO metadata + the unified social caption in the same request —
    // keeps the UX one-step and produces the copy the Newsletter and Social
    // pages pull from later.
    const [seo, social] = await Promise.all([
      generateSeoMeta({ titleEn, bodyEn: translatedText, tonePresetId }),
      generateSocialText({ title: titleEn ?? "", body: translatedText, tonePresetId }),
    ]);

    return NextResponse.json({
      filename: file.name,
      originalText,
      translatedText,
      seo,
      social,
      sizes: { originalChars: originalText.length, translatedChars: translatedText.length },
    });
  } catch (err) {
    return serverError(err);
  }
}
