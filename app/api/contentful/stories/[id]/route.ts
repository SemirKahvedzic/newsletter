import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { isContentfulConfigured } from "@/lib/contentful";
import { uploadAsset, updateStoryWithSeo } from "@/lib/contentful-write";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const inputSchema = z.object({
  internalName: z.string().min(1).max(255),
  categoryId: z.string().min(1),
  slug: z.string().min(1).max(255),
  title: z.string().min(1).max(255),
  photoCredit: z.string().max(255).optional(),
  excerpt: z.string().min(1),
  content: z.string().min(1),
  date: z.string().min(1),
  readingDuration: z.string().min(1).max(10),
  numberOfImages: z.number().int().min(1).max(100),
  isPublic: z.boolean(),
  insideRoarington: z.boolean(),
  seoTitle: z.string().min(1).max(255),
  seoDescription: z.string().min(1).max(1000),
  keywords: z.array(z.string().min(1).max(60)).max(30),
  publish: z.boolean(),
});

export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  if (!isContentfulConfigured()) {
    return NextResponse.json({ error: "Contentful is not configured" }, { status: 503 });
  }

  const { id } = await ctx.params;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch (err) {
    return badRequest(err);
  }

  const dataRaw = formData.get("data");
  if (typeof dataRaw !== "string") {
    return NextResponse.json({ error: "Missing data field" }, { status: 400 });
  }

  let parsed: z.infer<typeof inputSchema>;
  try {
    parsed = inputSchema.parse(JSON.parse(dataRaw));
  } catch (err) {
    return badRequest(err);
  }

  // Image is optional on update — only present if user picked a replacement
  const image = formData.get("image");
  let newImageAssetId: string | undefined;
  if (image instanceof File && image.size > 0) {
    if (image.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: `Image exceeds ${MAX_IMAGE_BYTES} bytes` }, { status: 413 });
    }
    if (!image.type.startsWith("image/")) {
      return NextResponse.json({ error: "Uploaded file is not an image" }, { status: 400 });
    }
    try {
      const uploaded = await uploadAsset({
        file: image,
        title: parsed.title || parsed.internalName,
        publish: parsed.publish,
      });
      newImageAssetId = uploaded.id;
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : String(err) }, "Asset upload failed");
      return serverError(err);
    }
  }

  try {
    const result = await updateStoryWithSeo({
      entryId: id,
      ...parsed,
      newImageAssetId,
    });
    return NextResponse.json(result);
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "Contentful update failed");
    return serverError(err);
  }
}
