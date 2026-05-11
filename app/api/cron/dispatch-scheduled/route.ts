import { NextResponse, type NextRequest } from "next/server";
import { NewsletterStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { sendProduction } from "@/lib/services/email.service";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 300;

function isAuthorised(req: NextRequest): boolean {
  const header = req.headers.get("authorization");
  return header === `Bearer ${env.CRON_SECRET}`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorised(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const now = new Date();
  const due = await db.newsletter.findMany({
    where: {
      status: NewsletterStatus.SCHEDULED,
      scheduledFor: { lte: now },
    },
    select: { id: true },
  });

  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const n of due) {
    try {
      await sendProduction(n.id);
      results.push({ id: n.id, ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error({ err, newsletterId: n.id }, "cron: send failed");
      results.push({ id: n.id, ok: false, error: msg });
    }
  }

  return NextResponse.json({ processed: due.length, results });
}
