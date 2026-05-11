import { NextResponse, type NextRequest } from "next/server";
import { StoryStatus, SyncStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission, serverError } from "@/lib/api";
import { syncStory } from "@/lib/services/contentful.service";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("story:sync");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  const story = await db.story.findUniqueOrThrow({ where: { id } });
  if (story.status !== StoryStatus.APPROVED && story.status !== StoryStatus.SYNCED) {
    return NextResponse.json({ error: `Cannot sync from status ${story.status}` }, { status: 400 });
  }

  await db.story.update({
    where: { id },
    data: { syncStatus: SyncStatus.IN_PROGRESS },
  });

  try {
    const result = await syncStory(id);
    const updated = await db.story.update({
      where: { id },
      data: {
        status: StoryStatus.SYNCED,
        syncStatus: SyncStatus.SUCCESS,
      },
    });
    return NextResponse.json({ story: updated, contentful: result });
  } catch (err) {
    await db.story.update({
      where: { id },
      data: { syncStatus: SyncStatus.FAILED },
    });
    return serverError(err);
  }
}
