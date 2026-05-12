import { put, del, list, type PutBlobResult } from "@vercel/blob";

// Vercel Blob auto-reads BLOB_READ_WRITE_TOKEN from env; we still import env at the
// top level elsewhere so missing tokens surface at boot rather than first upload.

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

/** Server-side upload of a small buffer (used for incidental writes only — the
 *  main client upload goes through @vercel/blob/client.upload). */
export async function putBuffer(
  folderId: string,
  relativePath: string,
  buffer: Buffer,
  contentType: string,
): Promise<PutBlobResult> {
  return put(blobPathname(folderId, relativePath), buffer, {
    access: "public",
    contentType,
    addRandomSuffix: true,
  });
}

/** Fetch a blob by its public URL and return as a Buffer. */
export async function readFromUrl(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Blob fetch failed: ${res.status} ${res.statusText}`);
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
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

/** The pathname prefix tokens are scoped to. Used by handleUpload to allow
 *  uploads only under a folder we control. */
export function folderUploadPrefix(folderId: string): string {
  return `${FOLDER_PREFIX}/${folderId}/`;
}
