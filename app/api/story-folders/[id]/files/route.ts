import { NextResponse, type NextRequest } from "next/server";
import { put } from "@vercel/blob";
import { db } from "@/lib/db";
import { requireSession, serverError } from "@/lib/api";
import {
  blobPathname,
  normaliseRelativePath,
} from "@/lib/services/storage.service";
import { classifyFile } from "@/lib/services/folder.service";
import { StoryFileKind } from "@prisma/client";

export const runtime = "nodejs";
export const maxDuration = 60;

// Stay safely under Vercel's 4.5 MB function body limit on Hobby/Pro tiers.
const MAX_FILE_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  const folder = await db.storyFolder.findUnique({
    where: { id },
    select: { id: true, ownerId: true },
  });
  if (!folder) return NextResponse.json({ error: "Folder not found" }, { status: 404 });
  if (folder.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    const relativePathRaw = (form.get("relativePath") as string | null) ?? "";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing 'file' field" }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: `"${file.name}" is empty` }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          error: `"${file.name}" is ${Math.round(file.size / 1024 / 1024)} MB, over the ${Math.round(
            MAX_FILE_BYTES / 1024 / 1024,
          )} MB per-file limit.`,
        },
        { status: 413 },
      );
    }

    const rel = normaliseRelativePath(relativePathRaw || file.name);
    const baseName = rel.split("/").pop() ?? file.name;
    const mime = file.type || "application/octet-stream";
    const buffer = Buffer.from(await file.arrayBuffer());

    const blob = await put(blobPathname(folder.id, rel), buffer, {
      access: "private",
      contentType: mime,
      addRandomSuffix: true,
    });

    const kind = classifyFile(baseName, mime);
    let width: number | null = null;
    let height: number | null = null;
    if (kind === StoryFileKind.IMAGE) {
      try {
        const sharp = (await import("sharp")).default;
        const meta = await sharp(buffer).metadata();
        width = meta.width ?? null;
        height = meta.height ?? null;
      } catch {
        /* unreadable image still gets stored */
      }
    }

    const row = await db.storyFile.upsert({
      where: { folderId_relativePath: { folderId: folder.id, relativePath: rel } },
      update: {
        filename: baseName,
        mime,
        bytes: file.size,
        kind,
        storagePath: blob.url,
        width,
        height,
      },
      create: {
        folderId: folder.id,
        filename: baseName,
        relativePath: rel,
        mime,
        bytes: file.size,
        kind,
        storagePath: blob.url,
        width,
        height,
      },
    });

    return NextResponse.json({ file: row }, { status: 201 });
  } catch (err) {
    return serverError(err);
  }
}
