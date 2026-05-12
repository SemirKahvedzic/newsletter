import { del, get, list } from "@vercel/blob";

// Vercel Blob auto-reads BLOB_READ_WRITE_TOKEN from env.

const FOLDER_PREFIX = "story-folders";

/** Normalise a relative path so it can never escape its folder root and is safe
 *  to use both as a blob pathname and as a display path within the folder. */
export function normaliseRelativePath(input: string): string {
  return input
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => seg.replace(/[^a-zA-Z0-9._ ()\-]/g, "_"))
    .filter(Boolean)
    .join("/");
}

export function blobPathname(folderId: string, relativePath: string): string {
  return `${FOLDER_PREFIX}/${folderId}/${normaliseRelativePath(relativePath)}`;
}

/** Fetch a blob by URL (or pathname) from the private store and return as a Buffer. */
export async function readFromUrl(url: string): Promise<Buffer> {
  const result = await get(url, { access: "private" });
  if (!result) throw new Error("Blob not found");
  if (!result.stream) throw new Error("Blob has no body");
  const arr = await new Response(result.stream).arrayBuffer();
  return Buffer.from(arr);
}

/** Open a private blob as a stream. Used to proxy file reads through our
 *  authenticated route. Returns null if missing. */
export async function openStream(url: string): Promise<{
  stream: ReadableStream;
  contentType: string | null;
  size: number | null;
} | null> {
  const result = await get(url, { access: "private" });
  if (!result || !result.stream) return null;
  return {
    stream: result.stream,
    contentType: result.blob?.contentType ?? null,
    size: result.blob?.size ?? null,
  };
}

/** Delete a single blob by URL. Tolerant — missing blobs do not throw. */
export async function deleteByUrl(url: string): Promise<void> {
  try {
    await del(url);
  } catch {
    /* ignore — already gone is fine */
  }
}

/** Delete every blob inside a folder's prefix. Used when a folder is removed. */
export async function deleteFolderBlobs(folderId: string): Promise<void> {
  const prefix = `${FOLDER_PREFIX}/${folderId}/`;
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor });
    if (page.blobs.length > 0) {
      await del(page.blobs.map((b) => b.url));
    }
    cursor = page.cursor;
  } while (cursor);
}
