import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { generateSeoMeta } from "@/lib/services/claude.service";

export const runtime = "nodejs";
export const maxDuration = 60;

const schema = z.object({
  titleEn: z.string().optional(),
  bodyEn: z.string().min(20),
  tonePresetId: z.string().nullable().optional(),
});

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  try {
    const input = schema.parse(await req.json());
    const seo = await generateSeoMeta({
      titleEn: input.titleEn,
      bodyEn: input.bodyEn,
      tonePresetId: input.tonePresetId ?? null,
    });
    return NextResponse.json({ seo });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
