import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "@/lib/env";

const ROOT = path.isAbsolute(env.STORAGE_DIR)
  ? env.STORAGE_DIR
  : path.resolve(process.cwd(), env.STORAGE_DIR);

/** Normalise a relative path so it can never escape its folder root. */
export function safeRelative(rel: string): string {
  const normalised = path.posix.normalize(rel.replace(/\\/g, "/"));
  if (normalised.startsWith("..") || path.isAbsolute(normalised)) {
    throw new Error(`Refusing unsafe path: ${rel}`);
  }
  return normalised.replace(/^\/+/, "");
}

/** Absolute path on disk for a folder's root. */
export function folderRoot(folderId: string): string {
  return path.join(ROOT, "story-folders", folderId);
}

/** Absolute disk path for a single file within a folder. */
export function filePath(folderId: string, relativePath: string): string {
  return path.join(folderRoot(folderId), safeRelative(relativePath));
}

export async function writeFile(folderId: string, relativePath: string, buffer: Buffer): Promise<string> {
  const full = filePath(folderId, relativePath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buffer);
  return full;
}

export async function readFile(folderId: string, relativePath: string): Promise<Buffer> {
  return fs.readFile(filePath(folderId, relativePath));
}

export async function deleteFile(folderId: string, relativePath: string): Promise<void> {
  await fs.unlink(filePath(folderId, relativePath)).catch(() => {});
}

export async function deleteFolder(folderId: string): Promise<void> {
  await fs.rm(folderRoot(folderId), { recursive: true, force: true });
}

export async function listFolderFiles(folderId: string): Promise<{ relativePath: string; bytes: number }[]> {
  const root = folderRoot(folderId);
  const out: { relativePath: string; bytes: number }[] = [];
  async function walk(dir: string, prefix = "") {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) await walk(abs, rel);
      else {
        const stat = await fs.stat(abs);
        out.push({ relativePath: rel, bytes: stat.size });
      }
    }
  }
  await walk(root);
  return out;
}
