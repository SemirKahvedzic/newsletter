import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { logActivity } from "@/lib/activity/log";
import { normalizeTypography } from "@/lib/text/typography";

export const runtime = "nodejs";

const imageRef = z.object({
  key: z.string().min(1).max(300),
  url: z.string().url().max(1000),
});

// Enforce the deterministic English typography rules (curly apostrophes etc.)
// on every stored body/tags string, so manually typed or pasted copy matches
// AI-generated copy — the same rule claude.service applies at generation time.
const platformPayload = z.object({
  body: z.string().min(1).max(4000).transform(normalizeTypography),
  tags: z.string().max(500).transform(normalizeTypography),
  images: z.array(imageRef).max(10).optional().default([]),
});

const patchSchema = z.object({
  sourceTitle: z.string().min(1).max(300).optional(),
  linkedin: platformPayload.nullable().optional(),
  instagram: platformPayload.nullable().optional(),
  facebook: platformPayload.nullable().optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  // Any authenticated user can view a social post (shared editing workflow).
  const post = await db.socialPost.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      lastEditedBy: { select: { id: true, name: true, email: true } },
    },
  });
  if (!post) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ post });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    const input = patchSchema.parse(await req.json());

    // Any authenticated user can edit; confirm the post still exists.
    const existing = await db.socialPost.findUnique({
      where: { id },
      select: { id: true, sourceTitle: true },
    });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const data: Record<string, unknown> = {
      sourceTitle: input.sourceTitle,
      lastEditedById: session.user.id,
    };
    if (input.linkedin !== undefined) {
      data.linkedinBody = input.linkedin?.body ?? null;
      data.linkedinTags = input.linkedin?.tags ?? null;
      data.linkedinImages = input.linkedin?.images ?? [];
    }
    if (input.instagram !== undefined) {
      data.instagramBody = input.instagram?.body ?? null;
      data.instagramTags = input.instagram?.tags ?? null;
      data.instagramImages = input.instagram?.images ?? [];
    }
    if (input.facebook !== undefined) {
      data.facebookBody = input.facebook?.body ?? null;
      data.facebookTags = input.facebook?.tags ?? null;
      data.facebookImages = input.facebook?.images ?? [];
    }

    await db.socialPost.update({ where: { id }, data });

    void logActivity({
      actorId: session.user.id,
      action: "UPDATED",
      entity: "SOCIAL_POST",
      entityId: id,
      entityLabel: input.sourceTitle ?? existing.sourceTitle,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    // Delete is destructive — scoped to creator or admin.
    const post = await db.socialPost.findUnique({
      where: { id },
      select: { ownerId: true, sourceTitle: true },
    });
    if (!post) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (post.ownerId !== session.user.id && session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await db.socialPost.delete({ where: { id } });
    void logActivity({
      actorId: session.user.id,
      action: "DELETED",
      entity: "SOCIAL_POST",
      entityId: id,
      entityLabel: post.sourceTitle,
    });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
