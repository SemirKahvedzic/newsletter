import { NextResponse, type NextRequest } from "next/server";
import { StoryStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { slugify, uniqueSlug } from "@/lib/slug";
import { requirePermission, badRequest, serverError } from "@/lib/api";
import { createStorySchema } from "@/lib/validators/story";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const sessionOrError = await requirePermission("story:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as StoryStatus | null;
  const q = searchParams.get("q") ?? "";

  const stories = await db.story.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { titleIt: { contains: q, mode: "insensitive" } },
              { titleEn: { contains: q, mode: "insensitive" } },
              { slug: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { updatedAt: "desc" },
    include: { heroImage: true, author: { select: { name: true, email: true } } },
    take: 100,
  });

  return NextResponse.json({ stories });
}

export async function POST(req: NextRequest) {
  const sessionOrError = await requirePermission("story:create");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const body = await req.json();
    const input = createStorySchema.parse(body);

    const existing = await db.story.findMany({
      where: { slug: { startsWith: slugify(input.titleIt).slice(0, 60) } },
      select: { slug: true },
    });
    const slug = uniqueSlug(input.titleIt, existing.map((s) => s.slug));

    const story = await db.story.create({
      data: {
        slug,
        titleIt: input.titleIt,
        subtitleIt: input.subtitleIt ?? undefined,
        bodyIt: input.bodyIt,
        category: input.category ?? undefined,
        tonePresetId: input.tonePresetId ?? undefined,
        authorId: session.user.id,
        status: StoryStatus.DRAFT,
      },
    });

    return NextResponse.json({ story }, { status: 201 });
  } catch (err) {
    return badRequest(err);
  }
}
