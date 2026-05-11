import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requirePermission, badRequest, serverError } from "@/lib/api";
import { updateStorySchema } from "@/lib/validators/story";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("story:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  const story = await db.story.findUnique({
    where: { id },
    include: {
      heroImage: true,
      gallery: { orderBy: { order: "asc" } },
      author: { select: { id: true, name: true, email: true } },
      reviewer: { select: { id: true, name: true, email: true } },
      syncLogs: { orderBy: { createdAt: "desc" }, take: 10 },
      aiGenerations: { orderBy: { createdAt: "desc" }, take: 10 },
      tonePreset: true,
    },
  });

  if (!story) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ story });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("story:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const body = await req.json();
    const input = updateStorySchema.parse(body);

    const existing = await db.story.findUniqueOrThrow({ where: { id } });
    if (typeof input.version === "number" && input.version !== existing.version) {
      return NextResponse.json({ error: "Version conflict", currentVersion: existing.version }, { status: 409 });
    }

    const { version, ...rest } = input;
    const story = await db.story.update({
      where: { id },
      data: { ...rest, version: existing.version + 1 },
    });

    return NextResponse.json({ story });
  } catch (err) {
    return badRequest(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("story:delete");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    await db.story.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
