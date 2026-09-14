import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
};

export type SendEmailResult =
  | { sent: true; id: string }
  | { sent: false; reason: "no_api_key" | "no_from_address" | "error"; error?: string };

/**
 * Send an email via Resend's HTTP API.
 * No-op (logs and returns) if RESEND_API_KEY or EMAIL_FROM is not configured,
 * so the app works locally without email infrastructure.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  if (!env.RESEND_API_KEY) {
    logger.info({ to: input.to, subject: input.subject }, "sendEmail skipped — RESEND_API_KEY not set");
    return { sent: false, reason: "no_api_key" };
  }
  if (!env.EMAIL_FROM) {
    logger.warn({ to: input.to, subject: input.subject }, "sendEmail skipped — EMAIL_FROM not set");
    return { sent: false, reason: "no_from_address" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: Array.isArray(input.to) ? input.to : [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        reply_to: input.replyTo,
      }),
    });

    if (!res.ok) {
      const errorText = await res.text();
      logger.error({ status: res.status, errorText, subject: input.subject }, "Resend send failed");
      return { sent: false, reason: "error", error: `${res.status}: ${errorText}` };
    }

    const data = (await res.json()) as { id: string };
    return { sent: true, id: data.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ err: message, subject: input.subject }, "Resend send threw");
    return { sent: false, reason: "error", error: message };
  }
}

// Re-exported so existing callers keep importing it from here; the logic
// now lives in lib/app-url.ts, shared with the page metadata.
export { appUrl } from "@/lib/app-url";
