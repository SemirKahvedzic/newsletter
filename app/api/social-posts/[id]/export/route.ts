import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";

export const runtime = "nodejs";

const platformEnum = z.enum(["linkedin", "instagram", "facebook"]);

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    const platform = platformEnum.parse(new URL(req.url).searchParams.get("platform"));

    const post = await db.socialPost.findUnique({ where: { id } });
    if (!post) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (post.ownerId !== session.user.id && session.user.role !== "ADMIN")
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const body =
      platform === "linkedin"
        ? post.linkedinBody
        : platform === "instagram"
          ? post.instagramBody
          : post.facebookBody;
    const tags =
      platform === "linkedin"
        ? post.linkedinTags
        : platform === "instagram"
          ? post.instagramTags
          : post.facebookTags;

    if (!body) {
      return NextResponse.json(
        { error: `This post has no ${platform} content.` },
        { status: 400 },
      );
    }

    const content = tags ? `${body}\n\n${tags}\n` : `${body}\n`;
    const safe =
      post.sourceTitle.replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\s+/g, "-") || "social-post";

    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safe}-${platform}.txt"`,
      },
    });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
