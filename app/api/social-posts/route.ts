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

const baseSchema = z.object({
  sourceTitle: z.string().min(1).max(300),
  documentId: z.string().min(1).nullable().optional(),
  tonePresetId: z.string().nullable().optional(),
  linkedin: platformPayload.nullable().optional(),
  instagram: platformPayload.nullable().optional(),
  facebook: platformPayload.nullable().optional(),
});

export async function GET() {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  // Collaborative workflow — every authenticated user sees every social post.
  const posts = await db.socialPost.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      sourceTitle: true,
      ownerId: true,
      owner: { select: { name: true, email: true } },
      lastEditedBy: { select: { name: true, email: true } },
      linkedinBody: true,
      instagramBody: true,
      facebookBody: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ posts });
}

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const input = baseSchema.parse(await req.json());
    if (!input.linkedin && !input.instagram && !input.facebook) {
      return NextResponse.json({ error: "At least one platform must be filled." }, { status: 400 });
    }

    if (input.documentId) {
      const exists = await db.translatedDocument.count({ where: { id: input.documentId } });
      if (exists !== 1) {
        return NextResponse.json({ error: "Referenced document no longer exists." }, { status: 400 });
      }
    }

    const post = await db.socialPost.create({
      data: {
        ownerId: session.user.id,
        lastEditedById: session.user.id,
        documentId: input.documentId ?? null,
        sourceTitle: input.sourceTitle,
        tonePresetId: input.tonePresetId ?? null,
        linkedinBody: input.linkedin?.body ?? null,
        linkedinTags: input.linkedin?.tags ?? null,
        linkedinImages: input.linkedin?.images ?? [],
        instagramBody: input.instagram?.body ?? null,
        instagramTags: input.instagram?.tags ?? null,
        instagramImages: input.instagram?.images ?? [],
        facebookBody: input.facebook?.body ?? null,
        facebookTags: input.facebook?.tags ?? null,
        facebookImages: input.facebook?.images ?? [],
      },
      select: { id: true },
    });

    void logActivity({
      actorId: session.user.id,
      action: "CREATED",
      entity: "SOCIAL_POST",
      entityId: post.id,
      entityLabel: input.sourceTitle,
      metadata: {
        platforms: [
          input.linkedin ? "linkedin" : null,
          input.instagram ? "instagram" : null,
          input.facebook ? "facebook" : null,
        ].filter((p): p is string => p !== null),
      },
    });

    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
