import { StoryFileKind } from "@prisma/client";
import { db } from "@/lib/db";
import { slugify, uniqueSlug } from "@/lib/slug";
import * as storage from "@/lib/services/storage.service";

const DOC_EXTS = ["doc", "docx", "txt", "md", "rtf", "pdf", "odt"];
const IMAGE_EXTS = ["jpg", "jpeg", "png", "gif", "webp", "avif", "heic", "heif", "tiff", "tif", "bmp", "svg"];

export function classifyFile(filename: string, mime: string): StoryFileKind {
  const ext = (filename.split(".").pop() ?? "").toLowerCase();
  if (mime.startsWith("image/") || IMAGE_EXTS.includes(ext)) return StoryFileKind.IMAGE;
  if (mime.startsWith("text/") || mime.includes("word") || mime.includes("pdf") || DOC_EXTS.includes(ext))
    return StoryFileKind.DOCUMENT;
  return StoryFileKind.OTHER;
}

export async function createFolder(input: { name: string; ownerId: string }) {
  const existing = await db.storyFolder.findMany({
    where: { slug: { startsWith: slugify(input.name).slice(0, 60) } },
    select: { slug: true },
  });
  const slug = uniqueSlug(input.name, existing.map((e) => e.slug));
  return db.storyFolder.create({
    data: { name: input.name, slug, ownerId: input.ownerId },
  });
}

export async function deleteFolder(folderId: string) {
  // Cascade in DB removes StoryFile rows; we also wipe the matching blobs.
  await db.storyFolder.delete({ where: { id: folderId } });
  await storage.deleteFolderBlobs(folderId);
}

export async function deleteFile(folderId: string, fileId: string) {
  const file = await db.storyFile.findUnique({ where: { id: fileId } });
  if (!file || file.folderId !== folderId) return;
  await db.storyFile.delete({ where: { id: fileId } });
  await storage.deleteByUrl(file.storagePath);
}
