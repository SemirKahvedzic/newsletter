import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requirePermission, badRequest } from "@/lib/api";
import { createNewsletterSchema } from "@/lib/validators/newsletter";
import {
  attachApprovedStories,
  createDraft,
  generateWeeklyNewsletter,
} from "@/lib/services/newsletter.service";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET() {
  const sessionOrError = await requirePermission("newsletter:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  const newsletters = await db.newsletter.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      stories: { include: { story: { select: { titleEn: true, slug: true } } } },
      tonePreset: { select: { name: true } },
      createdBy: { select: { name: true, email: true } },
    },
    take: 50,
  });

  return NextResponse.json({ newsletters });
}

export async function POST(req: NextRequest) {
  const sessionOrError = await requirePermission("newsletter:create");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const body = await req.json();
    const input = createNewsletterSchema.parse(body);

    if (input.autoGenerate) {
      const nl = await generateWeeklyNewsletter({
        trigger: "manual",
        createdById: session.user.id,
        title: input.title,
        tonePresetId: input.tonePresetId,
      });
      return NextResponse.json({ newsletter: nl }, { status: 201 });
    }

    const draft = await createDraft({
      title: input.title,
      createdById: session.user.id,
      tonePresetId: input.tonePresetId,
    });

    const withStories = input.storyIds?.length
      ? await attachApprovedStories(draft.id, input.storyIds)
      : draft;

    return NextResponse.json({ newsletter: withStories }, { status: 201 });
  } catch (err) {
    return badRequest(err);
  }
}
