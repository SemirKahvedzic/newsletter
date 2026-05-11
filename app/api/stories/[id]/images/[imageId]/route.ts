import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission, badRequest, serverError } from "@/lib/api";
import { deleteImage } from "@/lib/services/image.service";

export const runtime = "nodejs";

const patchSchema = z.object({
  altIt: z.string().optional(),
  altEn: z.string().optional(),
  order: z.number().int().optional(),
  setAsHero: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; imageId: string }> }
) {
  const sessionOrError = await requirePermission("story:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id: storyId, imageId } = await params;

  try {
    const body = await req.json();
    const input = patchSchema.parse(body);

    const image = await db.storyImage.update({
      where: { id: imageId },
      data: {
        altIt: input.altIt,
        altEn: input.altEn,
        order: input.order,
      },
    });

    if (input.setAsHero) {
      await db.story.update({ where: { id: storyId }, data: { heroImageId: imageId } });
    }

    return NextResponse.json({ image });
  } catch (err) {
    return badRequest(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; imageId: string }> }
) {
  const sessionOrError = await requirePermission("story:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { imageId } = await params;

  try {
    await deleteImage(imageId);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
