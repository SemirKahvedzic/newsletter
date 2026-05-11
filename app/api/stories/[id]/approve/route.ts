import { NextResponse, type NextRequest } from "next/server";
import { StoryStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/api";
import { canTransition } from "@/lib/permissions";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("story:approve");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  const story = await db.story.findUniqueOrThrow({
    where: { id },
    include: { heroImage: true },
  });

  if (!canTransition(session.user.role, story.status, "approve")) {
    return NextResponse.json({ error: `Cannot approve from status ${story.status}` }, { status: 400 });
  }
  if (!story.titleEn || !story.bodyEn) {
    return NextResponse.json({ error: "Translation required before approval" }, { status: 400 });
  }
  if (!story.heroImageId) {
    return NextResponse.json({ error: "Hero image required before approval" }, { status: 400 });
  }

  const updated = await db.story.update({
    where: { id },
    data: {
      status: StoryStatus.APPROVED,
      approvedAt: new Date(),
      reviewerId: session.user.id,
    },
  });

  return NextResponse.json({ story: updated });
}
