import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, serverError } from "@/lib/api";
import { renderNewsletterHtml } from "@/lib/services/newsletter-html.service";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    const newsletter = await db.newsletter.findUnique({
      where: { id },
      include: { items: { orderBy: { order: "asc" } } },
    });
    if (!newsletter) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (newsletter.ownerId !== session.user.id && session.user.role !== "ADMIN")
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });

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
    });

    const safe = newsletter.title.replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\s+/g, "-") || "newsletter";

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safe}.html"`,
      },
    });
  } catch (err) {
    return serverError(err);
  }
}
