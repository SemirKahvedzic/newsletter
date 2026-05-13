import "server-only";
import { cma, CONTENT_TYPE } from "@/lib/contentful";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import type { AssetProps, EntryProps } from "contentful-management";

const LOCALE = "en-US";

function localized<T>(value: T): { [LOCALE]: T } {
  return { [LOCALE]: value };
}

function linkEntry(id: string) {
  return { sys: { type: "Link" as const, linkType: "Entry" as const, id } };
}
function linkAsset(id: string) {
  return { sys: { type: "Link" as const, linkType: "Asset" as const, id } };
}

async function logSync(args: {
  entity: string;
  entityId: string | null;
  action: "CREATE" | "UPDATE" | "PUBLISH" | "UNPUBLISH" | "ASSET_UPLOAD";
  status: "PENDING" | "IN_PROGRESS" | "SUCCESS" | "FAILED";
  error?: string;
}) {
  await db.contentfulSyncLog
    .create({
      data: {
        entity: args.entity,
        entityId: args.entityId,
        action: args.action,
        status: args.status,
        error: args.error,
      },
    })
    .catch((err) => logger.warn({ err: String(err) }, "ContentfulSyncLog write failed"));
}

export type UploadedAsset = { id: string; url: string; title: string };

/**
 * Upload a file as a Contentful Asset. Waits for processing to complete (URL
 * populated) and optionally publishes. Returns the asset id, public URL, and
 * title for downstream use (e.g. inserting `![title](url)` into Markdown).
 */
export async function uploadAsset(args: {
  file: File;
  title: string;
  publish: boolean;
}): Promise<UploadedAsset> {
  const client = await cma();
  const buffer = await args.file.arrayBuffer();

  let asset: AssetProps;
  try {
    asset = await client.asset.createFromFiles(
      {},
      {
        fields: {
          title: localized(args.title),
          description: localized(""),
          file: localized({
            file: buffer,
            contentType: args.file.type || "application/octet-stream",
            fileName: args.file.name,
          }),
        },
      }
    );
  } catch (err) {
    await logSync({ entity: "asset", entityId: null, action: "ASSET_UPLOAD", status: "FAILED", error: String(err) });
    throw err;
  }

  asset = await client.asset.processForAllLocales({}, asset);

  // Poll until processing completes (URL is set). Contentful is usually <2s.
  let url: string | undefined;
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const fresh = await client.asset.get({ assetId: asset.sys.id });
    url = (fresh.fields.file as Record<string, { url?: string }> | undefined)?.[LOCALE]?.url;
    if (url) {
      asset = fresh;
      break;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!url) {
    throw new Error("Asset processing timed out");
  }

  if (args.publish) {
    try {
      asset = await client.asset.publish({ assetId: asset.sys.id }, asset);
    } catch (err) {
      logger.warn({ err: String(err), assetId: asset.sys.id }, "Asset publish failed (kept as draft)");
    }
  }

  await logSync({ entity: "asset", entityId: asset.sys.id, action: "ASSET_UPLOAD", status: "SUCCESS" });
  return { id: asset.sys.id, url, title: args.title };
}

/**
 * Publish a Story (and its linked SEO entry) in Contentful. If the story has
 * unpublished changes, this brings them live. Returns whether the entry's
 * state actually changed so callers can produce a useful toast.
 */
export async function publishStoryAndSeo(entryId: string): Promise<{ alreadyPublished: boolean }> {
  const client = await cma();

  let story = await client.entry.get({ entryId });
  const alreadyPublished =
    Boolean(story.sys.publishedVersion) && story.sys.version === (story.sys.publishedVersion ?? 0) + 1;

  const seoId = (story.fields.seo as Record<string, { sys: { id: string } }> | undefined)?.[LOCALE]
    ?.sys?.id;

  if (seoId) {
    try {
      let seo = await client.entry.get({ entryId: seoId });
      const seoUpToDate =
        Boolean(seo.sys.publishedVersion) && seo.sys.version === (seo.sys.publishedVersion ?? 0) + 1;
      if (!seoUpToDate) {
        seo = await client.entry.publish({ entryId: seo.sys.id }, seo);
        await logSync({ entity: "seoInclude", entityId: seo.sys.id, action: "PUBLISH", status: "SUCCESS" });
      }
    } catch (err) {
      await logSync({
        entity: "seoInclude",
        entityId: seoId,
        action: "PUBLISH",
        status: "FAILED",
        error: String(err),
      });
      throw err;
    }
  }

  try {
    story = await client.entry.publish({ entryId: story.sys.id }, story);
    await logSync({ entity: "article", entityId: story.sys.id, action: "PUBLISH", status: "SUCCESS" });
  } catch (err) {
    await logSync({
      entity: "article",
      entityId: story.sys.id,
      action: "PUBLISH",
      status: "FAILED",
      error: String(err),
    });
    throw err;
  }

  return { alreadyPublished };
}

/**
 * Move a published Story back to DRAFT in Contentful. Unpublishes both the
 * article entry and its linked SEO entry. No-ops if already a draft.
 */
export async function setStoryDraft(entryId: string): Promise<{ wasPublished: boolean }> {
  const client = await cma();

  const story = await client.entry.get({ entryId });
  const wasPublished = Boolean(story.sys.publishedVersion);

  if (!wasPublished) {
    return { wasPublished: false };
  }

  const seoId = (story.fields.seo as Record<string, { sys: { id: string } }> | undefined)?.[LOCALE]
    ?.sys?.id;

  try {
    await client.entry.unpublish({ entryId: story.sys.id });
    await logSync({ entity: "article", entityId: story.sys.id, action: "UNPUBLISH", status: "SUCCESS" });
  } catch (err) {
    await logSync({
      entity: "article",
      entityId: story.sys.id,
      action: "UNPUBLISH",
      status: "FAILED",
      error: String(err),
    });
    throw err;
  }

  if (seoId) {
    try {
      const seo = await client.entry.get({ entryId: seoId });
      if (seo.sys.publishedVersion) {
        await client.entry.unpublish({ entryId: seo.sys.id });
        await logSync({ entity: "seoInclude", entityId: seo.sys.id, action: "UNPUBLISH", status: "SUCCESS" });
      }
    } catch (err) {
      // Story is already a draft at this point. Log but don't fail the request.
      await logSync({
        entity: "seoInclude",
        entityId: seoId,
        action: "UNPUBLISH",
        status: "FAILED",
        error: String(err),
      });
      logger.warn({ err: String(err), seoId }, "SEO unpublish failed (story is already draft)");
    }
  }

  return { wasPublished: true };
}

export type UpdateStoryInput = {
  entryId: string;
  internalName: string;
  categoryId: string;
  slug: string;
  title: string;
  photoCredit?: string;
  excerpt: string;
  content: string;
  date: string;
  readingDuration: string;
  numberOfImages: number;
  isPublic: boolean;
  insideRoarington: boolean;
  /** If set, link the story to this asset id (replacing the previous link). */
  newImageAssetId?: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  publish: boolean;
};

export type UpdateStoryResult = {
  storyEntryId: string;
  seoEntryId: string;
  published: boolean;
};

export async function updateStoryWithSeo(input: UpdateStoryInput): Promise<UpdateStoryResult> {
  const client = await cma();

  // Fetch current story to get version + linked SEO id + linked image id
  let story = await client.entry.get({ entryId: input.entryId });
  const currentSeoId = (story.fields.seo as Record<string, { sys: { id: string } }> | undefined)?.[LOCALE]
    ?.sys?.id;
  const currentImageId = (story.fields.image as Record<string, { sys: { id: string } }> | undefined)?.[
    LOCALE
  ]?.sys?.id;

  if (!currentSeoId) {
    throw new Error("Story is missing a linked SEO entry; cannot update.");
  }
  if (!currentImageId && !input.newImageAssetId) {
    throw new Error("Story is missing a hero image; upload one before saving.");
  }

  const imageAssetId = input.newImageAssetId ?? currentImageId!;

  // --- SEO ---
  let seo = await client.entry.get({ entryId: currentSeoId });
  seo.fields = {
    internalName: localized(`SEO: ${input.internalName}`),
    SEOtitle: localized(input.seoTitle),
    SEOdescription: localized(input.seoDescription),
    ...(input.keywords.length > 0 ? { keyWords: localized(input.keywords) } : {}),
  };
  try {
    seo = await client.entry.update({ entryId: seo.sys.id }, seo);
    await logSync({ entity: "seoInclude", entityId: seo.sys.id, action: "UPDATE", status: "SUCCESS" });
  } catch (err) {
    await logSync({
      entity: "seoInclude",
      entityId: seo.sys.id,
      action: "UPDATE",
      status: "FAILED",
      error: String(err),
    });
    throw err;
  }

  // --- Story ---
  story.fields = {
    internalName: localized(input.internalName),
    category: localized(linkEntry(input.categoryId)),
    slug: localized(input.slug),
    title: localized(input.title),
    image: localized(linkAsset(imageAssetId)),
    ...(input.photoCredit ? { photoCredit: localized(input.photoCredit) } : {}),
    excerpt: localized(input.excerpt),
    content: localized(input.content),
    date: localized(input.date),
    readingDuration: localized(input.readingDuration),
    numberOfImages: localized(input.numberOfImages),
    public: localized(input.isPublic),
    insideRoarington: localized(input.insideRoarington),
    seo: localized(linkEntry(seo.sys.id)),
  };
  try {
    story = await client.entry.update({ entryId: story.sys.id }, story);
    await logSync({ entity: "article", entityId: story.sys.id, action: "UPDATE", status: "SUCCESS" });
  } catch (err) {
    await logSync({
      entity: "article",
      entityId: story.sys.id,
      action: "UPDATE",
      status: "FAILED",
      error: String(err),
    });
    throw err;
  }

  let published = false;
  if (input.publish) {
    try {
      await client.entry.publish({ entryId: seo.sys.id }, seo);
      story = await client.entry.publish({ entryId: story.sys.id }, story);
      await logSync({ entity: "article", entityId: story.sys.id, action: "PUBLISH", status: "SUCCESS" });
      published = true;
    } catch (err) {
      await logSync({
        entity: "article",
        entityId: story.sys.id,
        action: "PUBLISH",
        status: "FAILED",
        error: String(err),
      });
      logger.warn({ err: String(err), entryId: story.sys.id }, "Story publish failed");
    }
  }

  return { storyEntryId: story.sys.id, seoEntryId: seo.sys.id, published };
}

export type CreateStoryInput = {
  internalName: string;
  categoryId: string;
  slug: string;
  title: string;
  photoCredit?: string;
  excerpt: string;
  content: string;
  date: string; // ISO
  readingDuration: string;
  numberOfImages: number;
  isPublic: boolean;
  insideRoarington: boolean;
  imageAssetId: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  publish: boolean;
};

export type CreateStoryResult = {
  storyEntryId: string;
  seoEntryId: string;
  published: boolean;
};

export async function createStoryWithSeo(input: CreateStoryInput): Promise<CreateStoryResult> {
  const client = await cma();

  // 1. Create the SEO entry first (Story requires a link to it)
  let seo: EntryProps;
  try {
    seo = await client.entry.create(
      { contentTypeId: CONTENT_TYPE.seo },
      {
        fields: {
          internalName: localized(`SEO: ${input.internalName}`),
          SEOtitle: localized(input.seoTitle),
          SEOdescription: localized(input.seoDescription),
          ...(input.keywords.length > 0 ? { keyWords: localized(input.keywords) } : {}),
        },
      }
    );
  } catch (err) {
    await logSync({ entity: "seoInclude", entityId: null, action: "CREATE", status: "FAILED", error: String(err) });
    throw err;
  }
  await logSync({ entity: "seoInclude", entityId: seo.sys.id, action: "CREATE", status: "SUCCESS" });

  // 2. Create the Story entry linked to SEO + category + image
  let story: EntryProps;
  try {
    story = await client.entry.create(
      { contentTypeId: CONTENT_TYPE.story },
      {
        fields: {
          internalName: localized(input.internalName),
          category: localized(linkEntry(input.categoryId)),
          slug: localized(input.slug),
          title: localized(input.title),
          image: localized(linkAsset(input.imageAssetId)),
          ...(input.photoCredit ? { photoCredit: localized(input.photoCredit) } : {}),
          excerpt: localized(input.excerpt),
          content: localized(input.content),
          date: localized(input.date),
          readingDuration: localized(input.readingDuration),
          numberOfImages: localized(input.numberOfImages),
          public: localized(input.isPublic),
          insideRoarington: localized(input.insideRoarington),
          seo: localized(linkEntry(seo.sys.id)),
        },
      }
    );
  } catch (err) {
    await logSync({ entity: "article", entityId: null, action: "CREATE", status: "FAILED", error: String(err) });
    throw err;
  }
  await logSync({ entity: "article", entityId: story.sys.id, action: "CREATE", status: "SUCCESS" });

  let published = false;
  if (input.publish) {
    try {
      await client.entry.publish({ entryId: seo.sys.id }, seo);
      story = await client.entry.publish({ entryId: story.sys.id }, story);
      await logSync({ entity: "article", entityId: story.sys.id, action: "PUBLISH", status: "SUCCESS" });
      published = true;
    } catch (err) {
      await logSync({
        entity: "article",
        entityId: story.sys.id,
        action: "PUBLISH",
        status: "FAILED",
        error: String(err),
      });
      // Don't throw — the entry is created, just not published. Caller can retry.
      logger.warn({ err: String(err), entryId: story.sys.id }, "Story publish failed");
    }
  }

  return { storyEntryId: story.sys.id, seoEntryId: seo.sys.id, published };
}
