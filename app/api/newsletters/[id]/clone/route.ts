import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, serverError } from "@/lib/api";

export const runtime = "nodejs";

/**
 * Clone an existing newsletter as a fresh draft owned by the caller.
 * Copies all editorial content (text, images, items, footer HTML) but NOT
 * comments or preview links — those are issue-specific and would create
 * confusing cross-references on the new draft.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    const source = await db.newsletter.findUnique({
      where: { id },
      include: { items: { orderBy: { order: "asc" } } },
    });
    if (!source) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (source.ownerId !== session.user.id && session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const clone = await db.newsletter.create({
      data: {
        ownerId: session.user.id,
        title: `${source.title} (copy)`,
        subtitle: source.subtitle,
        heroImageUrl: source.heroImageUrl,
        intro: source.intro,
        introButtonText: source.introButtonText,
        introButtonUrl: source.introButtonUrl,
        featuredImageUrl: source.featuredImageUrl,
        featuredTitle: source.featuredTitle,
        featuredBody: source.featuredBody,
        featuredButtonText: source.featuredButtonText,
        featuredLinkUrl: source.featuredLinkUrl,
        footerHtml: source.footerHtml,
        tonePresetId: source.tonePresetId,
        items: {
          create: source.items.map((it) => ({
            order: it.order,
            documentId: it.documentId,
            title: it.title,
            summary: it.summary,
            buttonText: it.buttonText,
            imageUrl: it.imageUrl,
            linkUrl: it.linkUrl,
          })),
        },
      },
      select: { id: true },
    });

    return NextResponse.json({ newsletter: clone }, { status: 201 });
  } catch (err) {
    return serverError(err);
  }
}
