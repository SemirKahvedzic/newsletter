import { del, list, put } from "@vercel/blob";
import { env } from "@/lib/env";

export const IMAGE_LIBRARY_LIMIT = 50;

// Library images live in their own *public* Blob store (the main
// BLOB_READ_WRITE_TOKEN store is private and only holds story-folder files).
// Public URLs are required because library images are pasted into newsletters
// and social posts. All blobs sit under one prefix so the store can be shared.
const PREFIX = "image-library/";

export function isImageLibraryConfigured() {
  return Boolean(env.newsletter_img_READ_WRITE_TOKEN);
}

function token() {
  if (!env.newsletter_img_READ_WRITE_TOKEN) {
    throw new Error("Image library is not configured");
  }
  return env.newsletter_img_READ_WRITE_TOKEN;
}

export type LibraryImage = {
  key: string;
  url: string;
  size: number;
  lastModified: string;
};

export async function listLibraryImages(): Promise<LibraryImage[]> {
  const items: LibraryImage[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: PREFIX, cursor, token: token() });
    for (const b of page.blobs) {
      items.push({
        key: b.pathname.slice(PREFIX.length),
        url: b.url,
        size: b.size,
        lastModified: b.uploadedAt.toISOString(),
      });
    }
    cursor = page.cursor;
  } while (cursor);
  return items.sort((a, b) => b.lastModified.localeCompare(a.lastModified));
}

export async function uploadLibraryImage(args: {
  body: Buffer;
  contentType: string;
  originalName: string;
}): Promise<LibraryImage> {
  const ext = (args.originalName.match(/\.[^.]+$/)?.[0] || "").toLowerCase();
  const baseName = args.originalName
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "image";
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const key = `${stamp}-${rand}-${baseName}${ext}`;

  const blob = await put(PREFIX + key, args.body, {
    access: "public",
    addRandomSuffix: false,
    contentType: args.contentType,
    cacheControlMaxAge: 31536000,
    token: token(),
  });

  return {
    key,
    url: blob.url,
    size: args.body.byteLength,
    lastModified: new Date().toISOString(),
  };
}

export async function deleteLibraryImage(key: string) {
  await del(PREFIX + key, { token: token() });
}

export async function pruneLibrary(limit = IMAGE_LIBRARY_LIMIT): Promise<string[]> {
  const items = await listLibraryImages();
  if (items.length <= limit) return [];
  const toRemove = items.slice(limit);
  await Promise.all(toRemove.map((it) => deleteLibraryImage(it.key)));
  return toRemove.map((it) => it.key);
}
