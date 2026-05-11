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

/** Sanitise an uploaded path so it can be stored safely. */
export function normaliseRelativePath(input: string): string {
  return input
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => seg.replace(/[^a-zA-Z0-9._ ()\-]/g, "_"))
    .filter(Boolean)
    .join("/");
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

export async function addFileToFolder(input: {
  folderId: string;
  filename: string;
  relativePath: string;
  mime: string;
  buffer: Buffer;
}) {
  const rel = normaliseRelativePath(input.relativePath || input.filename);
  const baseName = rel.split("/").pop()!;
  const storagePath = await storage.writeFile(input.folderId, rel, input.buffer);

  // We extract image dimensions lazily via sharp when present — kept optional
  let width: number | null = null;
  let height: number | null = null;
  const kind = classifyFile(baseName, input.mime);
  if (kind === StoryFileKind.IMAGE) {
    try {
      const sharp = (await import("sharp")).default;
      const meta = await sharp(input.buffer).metadata();
      width = meta.width ?? null;
      height = meta.height ?? null;
    } catch {
      /* ignore — non-decodable image still gets saved */
    }
  }

  return db.storyFile.upsert({
    where: { folderId_relativePath: { folderId: input.folderId, relativePath: rel } },
    update: {
      filename: baseName,
      mime: input.mime,
      bytes: input.buffer.length,
      kind,
      storagePath,
      width,
      height,
    },
    create: {
      folderId: input.folderId,
      filename: baseName,
      relativePath: rel,
      mime: input.mime,
      bytes: input.buffer.length,
      kind,
      storagePath,
      width,
      height,
    },
  });
}

export async function deleteFolder(folderId: string) {
  // Cascade in DB removes StoryFile rows; we still wipe the filesystem.
  await db.storyFolder.delete({ where: { id: folderId } });
  await storage.deleteFolder(folderId);
}

export async function deleteFile(folderId: string, fileId: string) {
  const file = await db.storyFile.findUnique({ where: { id: fileId } });
  if (!file || file.folderId !== folderId) return;
  await db.storyFile.delete({ where: { id: fileId } });
  await storage.deleteFile(folderId, file.relativePath);
}
