import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission, badRequest } from "@/lib/api";
import { renderAndPersist } from "@/lib/services/newsletter.service";

export const runtime = "nodejs";

const patchSchema = z.object({
  customBlurb: z.string().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; storyId: string }> }
) {
  const sessionOrError = await requirePermission("newsletter:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id, storyId } = await params;

  try {
    const body = await req.json();
    const input = patchSchema.parse(body);

    await db.newsletterStory.update({
      where: { newsletterId_storyId: { newsletterId: id, storyId } },
      data: { customBlurb: input.customBlurb ?? null },
    });

    // Re-render so the preview reflects the new blurb
    await renderAndPersist(id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return badRequest(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; storyId: string }> }
) {
  const sessionOrError = await requirePermission("newsletter:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id, storyId } = await params;

  await db.$transaction(async (tx) => {
    await tx.newsletterStory.delete({
      where: { newsletterId_storyId: { newsletterId: id, storyId } },
    });
    await tx.story.update({ where: { id: storyId }, data: { usedInNewsletterId: null } });
  });

  return new NextResponse(null, { status: 204 });
}
