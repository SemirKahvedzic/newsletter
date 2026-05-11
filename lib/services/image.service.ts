import sharp from "sharp";
import { ImageVariant } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { uploadAsset as uploadContentfulAsset } from "@/lib/services/contentful.service";

type VariantSpec = {
  variant: ImageVariant;
  width: number;
  quality: number;
  format: "webp" | "jpeg" | "preserve";
};

const VARIANTS: VariantSpec[] = [
  { variant: ImageVariant.ORIGINAL,  width: 0,    quality: 0,  format: "preserve" },
  { variant: ImageVariant.HERO,      width: 1600, quality: 85, format: "webp" },
  { variant: ImageVariant.OPTIMIZED, width: 1200, quality: 80, format: "webp" },
  { variant: ImageVariant.THUMBNAIL, width: 400,  quality: 75, format: "webp" },
];

async function buildVariant(buffer: Buffer, spec: VariantSpec): Promise<{ buffer: Buffer; mime: string; width: number; height: number }> {
  if (spec.variant === ImageVariant.ORIGINAL) {
    const meta = await sharp(buffer).metadata();
    return {
      buffer,
      mime: `image/${meta.format ?? "jpeg"}`,
      width: meta.width ?? 0,
      height: meta.height ?? 0,
    };
  }

  let pipeline = sharp(buffer).withMetadata().rotate();

  if (spec.variant === ImageVariant.HERO) {
    pipeline = pipeline.resize({ width: spec.width, withoutEnlargement: true, position: "attention" });
  } else {
    pipeline = pipeline.resize({ width: spec.width, withoutEnlargement: true });
  }

  if (spec.format === "webp") {
    pipeline = pipeline.webp({ quality: spec.quality, effort: 5 });
  } else {
    pipeline = pipeline.jpeg({ quality: spec.quality, mozjpeg: true });
  }

  const out = await pipeline.toBuffer({ resolveWithObject: true });
  return {
    buffer: out.data,
    mime: spec.format === "webp" ? "image/webp" : "image/jpeg",
    width: out.info.width,
    height: out.info.height,
  };
}

export async function ingestUpload(input: {
  buffer: Buffer;
  filename: string;
  mime: string;
  storyId: string;
  isHero?: boolean;
}): Promise<{ id: string; variant: ImageVariant; url: string }[]> {
  const story = await db.story.findUniqueOrThrow({ where: { id: input.storyId } });
  logger.info({ storyId: story.id, filename: input.filename, bytes: input.buffer.length }, "image: ingest start");

  const created: { id: string; variant: ImageVariant; url: string }[] = [];
  let heroImageId: string | null = null;

  for (const spec of VARIANTS) {
    const v = await buildVariant(input.buffer, spec);
    const ext = v.mime === "image/webp" ? "webp" : v.mime === "image/jpeg" ? "jpg" : input.filename.split(".").pop() ?? "bin";
    const variantFilename = `${story.slug}-${spec.variant.toLowerCase()}.${ext}`;

    const asset = await uploadContentfulAsset({
      buffer: v.buffer,
      filename: variantFilename,
      mime: v.mime,
      storyId: story.id,
    });

    const image = await db.storyImage.create({
      data: {
        storyId: story.id,
        variant: spec.variant,
        url: asset.url,
        width: v.width,
        height: v.height,
        bytes: v.buffer.length,
        mimeType: v.mime,
        contentfulAssetId: asset.assetId,
      },
    });

    if (spec.variant === ImageVariant.HERO) heroImageId = image.id;
    created.push({ id: image.id, variant: spec.variant, url: asset.url });
  }

  // Set hero pointer if requested and not already set
  if (input.isHero && heroImageId && !story.heroImageId) {
    await db.story.update({ where: { id: story.id }, data: { heroImageId } });
  }

  logger.info({ storyId: story.id, count: created.length }, "image: ingest done");
  return created;
}

export async function deleteImage(imageId: string): Promise<void> {
  const image = await db.storyImage.findUniqueOrThrow({ where: { id: imageId } });
  // Detach if this is a hero
  if (image.contentfulAssetId) {
    const { unpublishAsset, deleteAsset } = await import("@/lib/services/contentful.service");
    try {
      await unpublishAsset(image.contentfulAssetId);
      await deleteAsset(image.contentfulAssetId);
    } catch (err) {
      logger.warn({ err, assetId: image.contentfulAssetId }, "Contentful asset cleanup failed; deleting DB row anyway");
    }
  }
  await db.storyImage.delete({ where: { id: imageId } });
}
