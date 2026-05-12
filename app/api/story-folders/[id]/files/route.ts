import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { registerUploadedFile } from "@/lib/services/folder.service";
import { folderUploadPrefix } from "@/lib/services/storage.service";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_FILE_BYTES = 500 * 1024 * 1024;
const MAX_FOLDER_BYTES = 2 * 1024 * 1024 * 1024;

const fileSchema = z.object({
  relativePath: z.string().min(1).max(1024),
  filename: z.string().min(1).max(255),
  mime: z.string().max(255),
  bytes: z.number().int().nonnegative().max(MAX_FILE_BYTES),
  blobUrl: z.string().url(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});

const batchSchema = z.object({
  files: z.array(fileSchema).min(1).max(500),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  try {
    const input = batchSchema.parse(await req.json());

    const folder = await db.storyFolder.findUnique({ where: { id }, select: { id: true, ownerId: true } });
    if (!folder) return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    if (folder.ownerId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const total = input.files.reduce((a, f) => a + f.bytes, 0);
    if (total > MAX_FOLDER_BYTES) {
      return NextResponse.json(
        { error: `Folder is over the 2 GB total limit (${Math.round(total / 1024 / 1024)} MB)` },
        { status: 413 },
      );
    }

    // Ensure each blob URL was actually stored under this folder's prefix —
    // prevents callers from cross-attaching another folder's blobs.
    const prefix = folderUploadPrefix(folder.id);
    for (const f of input.files) {
      if (!f.blobUrl.includes(prefix)) {
        return NextResponse.json(
          { error: `Uploaded blob for "${f.filename}" is not under this folder.` },
          { status: 400 },
        );
      }
    }

    for (const f of input.files) {
      await registerUploadedFile({
        folderId: folder.id,
        filename: f.filename,
        relativePath: f.relativePath,
        mime: f.mime,
        bytes: f.bytes,
        blobUrl: f.blobUrl,
        width: f.width ?? null,
        height: f.height ?? null,
      });
    }

    return NextResponse.json({ count: input.files.length }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
