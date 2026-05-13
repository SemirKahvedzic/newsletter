import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSession, badRequest } from "@/lib/api";
import { isContentfulConfigured } from "@/lib/contentful";
import { publishStoryAndSeo, setStoryDraft } from "@/lib/contentful-write";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_IDS = 100;

const bodySchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(MAX_IDS),
  action: z.enum(["publish", "unpublish"]),
});

type ItemResult = { id: string; ok: boolean; error?: string };

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  if (!isContentfulConfigured()) {
    return NextResponse.json({ error: "Contentful is not configured" }, { status: 503 });
  }

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(await req.json());
  } catch (err) {
    return badRequest(err);
  }

  // Process serially to stay well under Contentful's CMA rate limit (~7 req/s).
  // Each publish/unpublish is ~3-4 CMA calls.
  const results: ItemResult[] = [];
  for (const id of parsed.ids) {
    try {
      if (parsed.action === "publish") {
        await publishStoryAndSeo(id);
      } else {
        await setStoryDraft(id);
      }
      results.push({ id, ok: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.warn({ err: message, id, action: parsed.action }, "Bulk action item failed");
      results.push({ id, ok: false, error: message });
    }
  }

  const okCount = results.filter((r) => r.ok).length;
  const failCount = results.length - okCount;
  return NextResponse.json({ results, okCount, failCount });
}
