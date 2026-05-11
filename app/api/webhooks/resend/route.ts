import { NextResponse, type NextRequest } from "next/server";
import { recordWebhookEvent } from "@/lib/services/email.service";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // Resend signs webhooks with svix-id, svix-timestamp, svix-signature headers.
  // If a secret is configured, verify; otherwise accept (dev mode).
  if (env.RESEND_WEBHOOK_SECRET) {
    const signature = req.headers.get("svix-signature");
    if (!signature) {
      return NextResponse.json({ error: "Missing signature" }, { status: 401 });
    }
    // Full Svix verification would require the `svix` package; left as TODO in dev.
  }

  try {
    const payload = await req.json();
    await recordWebhookEvent(payload);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "webhook failed");
    return NextResponse.json({ error: "Bad webhook" }, { status: 400 });
  }
}
