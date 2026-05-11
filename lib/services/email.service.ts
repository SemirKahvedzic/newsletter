import { Resend } from "resend";
import { NewsletterStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { renderAndPersist } from "@/lib/services/newsletter.service";

const resend = new Resend(env.RESEND_API_KEY);

const BATCH_SIZE = 100;

async function getRenderedNewsletter(newsletterId: string) {
  let newsletter = await db.newsletter.findUniqueOrThrow({ where: { id: newsletterId } });
  if (!newsletter.htmlContent || !newsletter.textContent) {
    await renderAndPersist(newsletterId);
    newsletter = await db.newsletter.findUniqueOrThrow({ where: { id: newsletterId } });
  }
  return newsletter;
}

export async function sendTest(newsletterId: string, to: string): Promise<void> {
  const newsletter = await getRenderedNewsletter(newsletterId);
  const html = newsletter.htmlContentOverride ?? newsletter.htmlContent!;

  const subject = `[TEST] ${newsletter.title}`;
  await resend.emails.send({
    from: env.RESEND_FROM_EMAIL,
    to: [to],
    subject,
    html,
    text: newsletter.textContent ?? undefined,
    headers: { "X-Entity-Ref-ID": `newsletter-test-${newsletterId}` },
  });

  logger.info({ newsletterId, to }, "newsletter: test sent");
}

export async function sendProduction(newsletterId: string): Promise<{ batchId: string; count: number }> {
  const newsletter = await getRenderedNewsletter(newsletterId);
  const sendable: NewsletterStatus[] = [NewsletterStatus.DRAFT, NewsletterStatus.SCHEDULED];
  if (!sendable.includes(newsletter.status)) {
    throw new Error(`Cannot send newsletter in status ${newsletter.status}`);
  }

  const subscribers = await db.newsletterSubscriber.findMany({
    where: { confirmed: true, unsubscribedAt: null },
  });
  if (subscribers.length === 0) throw new Error("No confirmed subscribers");

  const html = newsletter.htmlContentOverride ?? newsletter.htmlContent!;

  await db.newsletter.update({
    where: { id: newsletterId },
    data: { status: NewsletterStatus.SENDING, recipientCount: subscribers.length },
  });

  const batchId = `nl-${newsletterId}-${Date.now()}`;

  try {
    for (let i = 0; i < subscribers.length; i += BATCH_SIZE) {
      const chunk = subscribers.slice(i, i + BATCH_SIZE);
      await resend.batch.send(
        chunk.map((s) => ({
          from: env.RESEND_FROM_EMAIL,
          to: s.email,
          subject: newsletter.title,
          html,
          text: newsletter.textContent ?? undefined,
          headers: {
            "X-Entity-Ref-ID": batchId,
            "List-Unsubscribe": `<${env.NEXT_PUBLIC_APP_URL}/unsubscribe?token=${s.id}>`,
          },
        }))
      );
    }

    await db.newsletter.update({
      where: { id: newsletterId },
      data: {
        status: NewsletterStatus.SENT,
        sentAt: new Date(),
        resendBatchId: batchId,
      },
    });

    return { batchId, count: subscribers.length };
  } catch (err) {
    logger.error({ err, newsletterId }, "newsletter: send failed");
    await db.newsletter.update({
      where: { id: newsletterId },
      data: { status: NewsletterStatus.FAILED },
    });
    throw err;
  }
}

type ResendWebhookEvent = {
  type:
    | "email.sent"
    | "email.delivered"
    | "email.opened"
    | "email.clicked"
    | "email.bounced"
    | "email.complained";
  data: { headers?: Record<string, string>; email_id?: string };
};

export async function recordWebhookEvent(event: ResendWebhookEvent): Promise<void> {
  const refId = event.data.headers?.["X-Entity-Ref-ID"];
  if (!refId?.startsWith("nl-")) return;

  const newsletterId = refId.split("-")[1];
  if (!newsletterId) return;

  const inc: Record<string, { increment: number }> = {};
  if (event.type === "email.opened") inc.openCount = { increment: 1 };
  if (event.type === "email.clicked") inc.clickCount = { increment: 1 };
  if (event.type === "email.bounced") inc.bounceCount = { increment: 1 };

  if (Object.keys(inc).length === 0) return;

  await db.newsletter
    .update({ where: { id: newsletterId }, data: inc as never })
    .catch((err) => logger.warn({ err, newsletterId }, "webhook: newsletter update failed"));
}
