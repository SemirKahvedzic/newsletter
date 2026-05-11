import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { addFileToFolder, createFolder } from "@/lib/services/folder.service";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_FILE_BYTES = 50 * 1024 * 1024;       // 50 MB per file
const MAX_FOLDER_BYTES = 500 * 1024 * 1024;    // 500 MB total per upload

export async function GET() {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  const folders = await db.storyFolder.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      owner: { select: { name: true, email: true } },
      files: { select: { id: true, kind: true, bytes: true } },
    },
  });

  const summary = folders.map((f) => ({
    id: f.id,
    name: f.name,
    slug: f.slug,
    notes: f.notes,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    owner: f.owner,
    fileCount: f.files.length,
    imageCount: f.files.filter((x) => x.kind === "IMAGE").length,
    documentCount: f.files.filter((x) => x.kind === "DOCUMENT").length,
    totalBytes: f.files.reduce((acc, x) => acc + x.bytes, 0),
  }));

  return NextResponse.json({ folders: summary });
}

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const form = await req.formData();
    const folderName = (form.get("folderName") as string | null)?.trim();
    if (!folderName) {
      return NextResponse.json({ error: "Folder name is required" }, { status: 400 });
    }

    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    const paths = form.getAll("paths").map((p) => String(p));

    if (files.length === 0) {
      return NextResponse.json({ error: "No files provided" }, { status: 400 });
    }
    if (paths.length !== files.length) {
      return NextResponse.json(
        { error: "paths and files arrays must have the same length" },
        { status: 400 }
      );
    }

    let total = 0;
    for (const f of files) {
      if (f.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `"${f.name}" is over the 50 MB per-file limit` },
          { status: 413 }
        );
      }
      total += f.size;
    }
    if (total > MAX_FOLDER_BYTES) {
      return NextResponse.json(
        { error: `Folder is over the 500 MB upload limit (${Math.round(total / 1024 / 1024)} MB)` },
        { status: 413 }
      );
    }

    const folder = await createFolder({ name: folderName, ownerId: session.user.id });

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const relativePath = paths[i] || file.name;
      const buffer = Buffer.from(await file.arrayBuffer());
      await addFileToFolder({
        folderId: folder.id,
        filename: file.name,
        relativePath,
        mime: file.type || "application/octet-stream",
        buffer,
      });
    }

    return NextResponse.json({ folder: { id: folder.id, slug: folder.slug } }, { status: 201 });
  } catch (err) {
    return serverError(err);
  }
}
