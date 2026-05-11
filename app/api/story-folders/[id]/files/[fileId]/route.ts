import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, serverError } from "@/lib/api";
import { readFile } from "@/lib/services/storage.service";
import { deleteFile as deleteFileService } from "@/lib/services/folder.service";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> }
) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id, fileId } = await params;

  const file = await db.storyFile.findUnique({ where: { id: fileId } });
  if (!file || file.folderId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const buffer = await readFile(id, file.relativePath);
    const url = new URL(req.url);
    const disposition = url.searchParams.get("download")
      ? `attachment; filename="${file.filename}"`
      : `inline; filename="${file.filename}"`;
    return new NextResponse(buffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": file.mime || "application/octet-stream",
        "Content-Disposition": disposition,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> }
) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id, fileId } = await params;

  try {
    await deleteFileService(id, fileId);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
