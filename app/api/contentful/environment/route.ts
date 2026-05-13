import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { ENVIRONMENT_COOKIE, isContentfulConfigured, isEnvironmentValid } from "@/lib/contentful";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const bodySchema = z.object({
  environmentId: z.string().min(1).max(60),
});

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 90; // 90 days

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

  try {
    const valid = await isEnvironmentValid(parsed.environmentId);
    if (!valid) {
      return NextResponse.json({ error: `Unknown environment "${parsed.environmentId}"` }, { status: 400 });
    }
    const cookieStore = await cookies();
    cookieStore.set(ENVIRONMENT_COOKIE, parsed.environmentId, {
      maxAge: COOKIE_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
    return NextResponse.json({ environmentId: parsed.environmentId });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "Set environment failed");
    return serverError(err);
  }
}
