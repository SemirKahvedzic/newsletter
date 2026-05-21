import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { resolvePreviewToken } from "@/lib/newsletter/access";
import { serverError } from "@/lib/api";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  try {
    const resolved = await resolvePreviewToken(token);
    if (!resolved.ok) {
      const status = resolved.reason === "invalid" ? 404 : 410;
      return NextResponse.json({ error: resolved.reason }, { status });
    }

    const comments = await db.newsletterComment.findMany({
      where: { previewLinkId: resolved.link.id, deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        itemId: true,
        field: true,
        selectedText: true,
        body: true,
        suggestedText: true,
        status: true,
        guestName: true,
        resolutionNote: true,
        resolvedAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ comments });
  } catch (err) {
    return serverError(err);
  }
}
