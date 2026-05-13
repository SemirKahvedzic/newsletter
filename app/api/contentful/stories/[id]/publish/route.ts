import { NextResponse } from "next/server";
import { requireSession, serverError } from "@/lib/api";
import { isContentfulConfigured } from "@/lib/contentful";
import { publishStoryAndSeo } from "@/lib/contentful-write";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  if (!isContentfulConfigured()) {
    return NextResponse.json({ error: "Contentful is not configured" }, { status: 503 });
  }

  const { id } = await ctx.params;

  try {
    const result = await publishStoryAndSeo(id);
    return NextResponse.json(result);
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "Contentful publish failed");
    return serverError(err);
  }
}
