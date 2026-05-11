import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { Role } from "@prisma/client";
import { generateWeeklyNewsletter } from "@/lib/services/newsletter.service";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const header = req.headers.get("authorization");
  if (header !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Use the first admin as the "creator" of automated drafts
  const admin = await db.user.findFirst({ where: { role: Role.ADMIN } });
  if (!admin) {
    return NextResponse.json({ error: "No admin user found" }, { status: 500 });
  }

  try {
    const newsletter = await generateWeeklyNewsletter({
      trigger: "cron",
      createdById: admin.id,
    });
    return NextResponse.json({
      created: !!newsletter,
      newsletterId: newsletter?.id ?? null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err }, "weekly cron failed");
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
