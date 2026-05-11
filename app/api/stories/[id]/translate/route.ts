import { NextResponse, type NextRequest } from "next/server";
import { StoryStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission, serverError } from "@/lib/api";
import { canTransition } from "@/lib/permissions";
import { translateStory } from "@/lib/services/claude.service";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("story:translate");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  const story = await db.story.findUniqueOrThrow({ where: { id } });

  if (!canTransition(session.user.role, story.status, "translate")) {
    return NextResponse.json({ error: `Cannot translate from status ${story.status}` }, { status: 400 });
  }

  await db.story.update({
    where: { id },
    data: { status: StoryStatus.TRANSLATING },
  });

  try {
    const result = await translateStory({
      storyId: id,
      titleIt: story.titleIt,
      subtitleIt: story.subtitleIt,
      bodyIt: story.bodyIt,
      tonePresetId: story.tonePresetId,
    });

    const updated = await db.story.update({
      where: { id },
      data: {
        titleEn: result.titleEn,
        subtitleEn: result.subtitleEn ?? undefined,
        bodyEn: result.bodyEn,
        excerptEn: result.excerptEn,
        status: StoryStatus.TRANSLATED,
        version: { increment: 1 },
      },
    });

    return NextResponse.json({ story: updated });
  } catch (err) {
    await db.story.update({ where: { id }, data: { status: StoryStatus.FAILED } });
    return serverError(err);
  }
}
