import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, serverError } from "@/lib/api";
import { deleteFile as deleteFileService } from "@/lib/services/folder.service";
import { openStream } from "@/lib/services/storage.service";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id, fileId } = await params;

  const file = await db.storyFile.findUnique({ where: { id: fileId } });
  if (!file || file.folderId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const blob = await openStream(file.storagePath);
    if (!blob) return NextResponse.json({ error: "Blob missing" }, { status: 410 });

    const wantDownload = new URL(req.url).searchParams.get("download");
    const disposition = wantDownload
      ? `attachment; filename="${file.filename}"`
      : `inline; filename="${file.filename}"`;

    return new NextResponse(blob.stream, {
      status: 200,
      headers: {
        "Content-Type": blob.contentType ?? file.mime ?? "application/octet-stream",
        "Content-Disposition": disposition,
        ...(blob.size != null ? { "Content-Length": String(blob.size) } : {}),
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> },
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
