import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, serverError } from "@/lib/api";
import { deleteFile as deleteFileService } from "@/lib/services/folder.service";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id, fileId } = await params;

  const file = await db.storyFile.findUnique({ where: { id: fileId } });
  if (!file || file.folderId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Vercel Blob URLs are publicly readable but unguessable; we hop the user
  // there directly so the byte stream never has to traverse our function.
  return NextResponse.redirect(file.storagePath, 302);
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
