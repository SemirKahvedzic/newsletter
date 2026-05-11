import { createClient, type Environment } from "contentful-management";
import { ContentfulAction, SyncStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

const STORY_CONTENT_TYPE = "stories";
const DEFAULT_LOCALE = "en-US";
const IT_LOCALE = "it-IT";

let environmentPromise: Promise<Environment> | null = null;

async function getEnvironment(): Promise<Environment> {
  if (!environmentPromise) {
    environmentPromise = (async () => {
      const client = createClient({ accessToken: env.CONTENTFUL_MANAGEMENT_TOKEN });
      const space = await client.getSpace(env.CONTENTFUL_SPACE_ID);
      return await space.getEnvironment(env.CONTENTFUL_ENVIRONMENT);
    })();
  }
  return environmentPromise;
}

async function logSync(input: {
  storyId?: string | null;
  entity: "Story" | "Asset";
  entityId?: string | null;
  action: ContentfulAction;
  status: SyncStatus;
  error?: string | null;
  payload?: unknown;
}) {
  await db.contentfulSyncLog.create({
    data: {
      storyId: input.storyId ?? undefined,
      entity: input.entity,
      entityId: input.entityId ?? undefined,
      action: input.action,
      status: input.status,
      error: input.error ?? undefined,
      payload: (input.payload ?? undefined) as never,
    },
  });
}

// ── Assets ────────────────────────────────────────────────────────────────

export async function uploadAsset(input: {
  buffer: Buffer;
  filename: string;
  mime: string;
  storyId: string;
}): Promise<{ assetId: string; url: string }> {
  const environment = await getEnvironment();

  try {
    // Contentful expects an ArrayBuffer/Buffer-compatible payload; coerce to satisfy the SDK's narrow type
    const upload = await environment.createUpload({ file: input.buffer as unknown as ArrayBuffer });

    let asset = await environment.createAsset({
      fields: {
        title: { [DEFAULT_LOCALE]: input.filename },
        file: {
          [DEFAULT_LOCALE]: {
            contentType: input.mime,
            fileName: input.filename,
            uploadFrom: { sys: { type: "Link", linkType: "Upload", id: upload.sys.id } },
          },
        },
      },
    });

    asset = await asset.processForAllLocales();
    // Wait briefly for processing to complete
    let attempts = 0;
    while (!asset.fields.file?.[DEFAULT_LOCALE]?.url && attempts < 20) {
      await new Promise((r) => setTimeout(r, 500));
      asset = await environment.getAsset(asset.sys.id);
      attempts++;
    }

    asset = await asset.publish();

    const url = asset.fields.file?.[DEFAULT_LOCALE]?.url
      ? `https:${asset.fields.file[DEFAULT_LOCALE].url}`
      : "";

    await logSync({
      storyId: input.storyId,
      entity: "Asset",
      entityId: asset.sys.id,
      action: ContentfulAction.ASSET_UPLOAD,
      status: SyncStatus.SUCCESS,
    });

    return { assetId: asset.sys.id, url };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err: msg }, "Contentful asset upload failed");
    await logSync({
      storyId: input.storyId,
      entity: "Asset",
      action: ContentfulAction.ASSET_UPLOAD,
      status: SyncStatus.FAILED,
      error: msg,
    });
    throw err;
  }
}

export async function unpublishAsset(assetId: string): Promise<void> {
  const environment = await getEnvironment();
  const asset = await environment.getAsset(assetId);
  try {
    await asset.unpublish();
  } catch {
    // ignore — may not be published
  }
}

export async function deleteAsset(assetId: string): Promise<void> {
  const environment = await getEnvironment();
  const asset = await environment.getAsset(assetId);
  await asset.delete();
}

// ── Stories ───────────────────────────────────────────────────────────────

export async function syncStory(storyId: string): Promise<{ entryId: string; version: number }> {
  const story = await db.story.findUniqueOrThrow({
    where: { id: storyId },
    include: {
      heroImage: true,
      gallery: true,
      author: true,
    },
  });

  if (!story.titleEn || !story.bodyEn) {
    throw new Error("Story missing English translation");
  }
  if (!story.heroImage?.contentfulAssetId) {
    throw new Error("Story missing hero image with Contentful asset");
  }

  const environment = await getEnvironment();
  const heroLink = {
    sys: { type: "Link", linkType: "Asset", id: story.heroImage.contentfulAssetId },
  };
  const galleryLinks = story.gallery
    .filter((g) => g.contentfulAssetId && g.id !== story.heroImageId)
    .map((g) => ({
      sys: { type: "Link", linkType: "Asset", id: g.contentfulAssetId! },
    }));

  const fields = {
    title: { [DEFAULT_LOCALE]: story.titleEn, [IT_LOCALE]: story.titleIt },
    subtitle: { [DEFAULT_LOCALE]: story.subtitleEn ?? "", [IT_LOCALE]: story.subtitleIt ?? "" },
    slug: { [DEFAULT_LOCALE]: story.slug },
    excerpt: { [DEFAULT_LOCALE]: story.excerptEn ?? "", [IT_LOCALE]: story.excerptIt ?? "" },
    body: { [DEFAULT_LOCALE]: story.bodyEn, [IT_LOCALE]: story.bodyIt },
    heroImage: { [DEFAULT_LOCALE]: heroLink },
    gallery: { [DEFAULT_LOCALE]: galleryLinks },
    author: { [DEFAULT_LOCALE]: story.author.name ?? story.author.email },
    publishDate: { [DEFAULT_LOCALE]: (story.publishedAt ?? new Date()).toISOString() },
    category: { [DEFAULT_LOCALE]: story.category ?? "Editorial" },
  };

  try {
    let entry;
    let action: ContentfulAction;
    if (story.contentfulEntryId) {
      entry = await environment.getEntry(story.contentfulEntryId);
      entry.fields = fields as never;
      entry = await entry.update();
      action = ContentfulAction.UPDATE;
    } else {
      entry = await environment.createEntry(STORY_CONTENT_TYPE, { fields: fields as never });
      action = ContentfulAction.CREATE;
    }

    await logSync({
      storyId: story.id,
      entity: "Story",
      entityId: entry.sys.id,
      action,
      status: SyncStatus.SUCCESS,
    });

    await db.story.update({
      where: { id: story.id },
      data: {
        contentfulEntryId: entry.sys.id,
        contentfulVersion: entry.sys.version,
        syncedAt: new Date(),
      },
    });

    return { entryId: entry.sys.id, version: entry.sys.version };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err: msg, storyId }, "Contentful story sync failed");
    await logSync({
      storyId,
      entity: "Story",
      entityId: story.contentfulEntryId,
      action: story.contentfulEntryId ? ContentfulAction.UPDATE : ContentfulAction.CREATE,
      status: SyncStatus.FAILED,
      error: msg,
    });
    throw err;
  }
}

export async function publishEntry(storyId: string): Promise<void> {
  const story = await db.story.findUniqueOrThrow({ where: { id: storyId } });
  if (!story.contentfulEntryId) throw new Error("Story not synced");

  const environment = await getEnvironment();
  let entry = await environment.getEntry(story.contentfulEntryId);
  entry = await entry.publish();

  await logSync({
    storyId,
    entity: "Story",
    entityId: entry.sys.id,
    action: ContentfulAction.PUBLISH,
    status: SyncStatus.SUCCESS,
  });

  await db.story.update({
    where: { id: storyId },
    data: { contentfulVersion: entry.sys.version, publishedAt: new Date() },
  });
}

export async function unpublishEntry(storyId: string): Promise<void> {
  const story = await db.story.findUniqueOrThrow({ where: { id: storyId } });
  if (!story.contentfulEntryId) return;
  const environment = await getEnvironment();
  const entry = await environment.getEntry(story.contentfulEntryId);
  try {
    await entry.unpublish();
    await logSync({
      storyId,
      entity: "Story",
      entityId: entry.sys.id,
      action: ContentfulAction.UNPUBLISH,
      status: SyncStatus.SUCCESS,
    });
  } catch (err) {
    logger.warn({ err }, "Unpublish failed");
  }
}
