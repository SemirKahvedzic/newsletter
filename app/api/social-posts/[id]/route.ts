import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";

export const runtime = "nodejs";

const imageRef = z.object({
  key: z.string().min(1).max(300),
  url: z.string().url().max(1000),
});

const platformPayload = z.object({
  body: z.string().min(1).max(4000),
  tags: z.string().max(500),
  images: z.array(imageRef).max(10).optional().default([]),
});

const patchSchema = z.object({
  sourceTitle: z.string().min(1).max(300).optional(),
  linkedin: platformPayload.nullable().optional(),
  instagram: platformPayload.nullable().optional(),
  facebook: platformPayload.nullable().optional(),
});

async function loadOwned(id: string, userId: string, role?: Role) {
  const post = await db.socialPost.findUnique({ where: { id } });
  if (!post) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  if (post.ownerId !== userId && role !== "ADMIN")
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { post };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;
  // Admins can read any post; managers can only read their own.
  const r = await loadOwned(id, sessionOrError.user.id, sessionOrError.user.role);
  if (r.error) return r.error;
  return NextResponse.json({ post: r.post });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    const input = patchSchema.parse(await req.json());
    const r = await loadOwned(id, session.user.id);
    if (r.error) return r.error;

    const data: Record<string, unknown> = {
      sourceTitle: input.sourceTitle,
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
    const r = await loadOwned(id, session.user.id);
    if (r.error) return r.error;
    await db.socialPost.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
