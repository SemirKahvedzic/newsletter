import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { badRequest, serverError } from "@/lib/api";
import { canManageNewsletter } from "@/lib/newsletter/access";
import { renderNewsletterHtml } from "@/lib/services/newsletter-html.service";
import { sendEmail } from "@/lib/email/sendEmail";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";
export const maxDuration = 30;

const bodySchema = z.object({
  recipients: z.array(z.string().email()).min(1).max(5),
  note: z.string().max(500).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  try {
    const input = bodySchema.parse(await req.json());

    const access = await canManageNewsletter(id, session.user.id, session.user.role);
    if (!access.ok) {
      return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });
    }

    const newsletter = await db.newsletter.findUnique({
      where: { id },
      include: { items: { orderBy: { order: "asc" } } },
    });
    if (!newsletter) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const senderName = session.user.name ?? session.user.email;
    const html = renderNewsletterHtml({
      title: newsletter.title,
      subtitle: newsletter.subtitle,
      heroImageUrl: newsletter.heroImageUrl,
      intro: newsletter.intro,
      introButtonText: newsletter.introButtonText,
      introButtonUrl: newsletter.introButtonUrl,
      items: newsletter.items.map((it) => ({
        title: it.title,
        summary: it.summary,
        buttonText: it.buttonText,
        imageUrl: it.imageUrl,
        linkUrl: it.linkUrl,
      })),
      featured: {
        imageUrl: newsletter.featuredImageUrl,
        title: newsletter.featuredTitle,
        body: newsletter.featuredBody,
        buttonText: newsletter.featuredButtonText,
        linkUrl: newsletter.featuredLinkUrl,
      },
      footerHtml: newsletter.footerHtml,
      testBanner: { senderName, note: input.note ?? null },
    });

    const result = await sendEmail({
      to: input.recipients,
      subject: `[TEST] ${newsletter.title}`,
      html,
      replyTo: session.user.email,
    });

    if (!result.sent) {
      const message =
        result.reason === "no_api_key"
          ? "Email is not configured (set RESEND_API_KEY)."
          : result.reason === "no_from_address"
            ? "Email is not configured (set EMAIL_FROM)."
            : (result.error ?? "Send failed");
      return NextResponse.json({ error: message }, { status: 503 });
    }

    void logActivity({
      actorId: session.user.id,
      action: "TEST_SENT",
      entity: "NEWSLETTER",
      entityId: id,
      entityLabel: newsletter.title,
      metadata: { recipients: input.recipients, note: input.note ?? null },
    });

    return NextResponse.json({ ok: true, id: result.id, recipients: input.recipients });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
