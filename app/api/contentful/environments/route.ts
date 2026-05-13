import { NextResponse } from "next/server";
import { requireSession, serverError } from "@/lib/api";
import { isContentfulConfigured, listEnvironments, currentEnvironmentId } from "@/lib/contentful";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function GET() {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  if (!isContentfulConfigured()) {
    return NextResponse.json({ error: "Contentful is not configured" }, { status: 503 });
  }

  try {
    const [environments, current] = await Promise.all([listEnvironments(), currentEnvironmentId()]);
    return NextResponse.json({ environments, current });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "List environments failed");
    return serverError(err);
  }
}
