import { NextResponse, type NextRequest } from "next/server";
import JSZip from "jszip";
import { db } from "@/lib/db";
import { requireSession, serverError } from "@/lib/api";
import { readFromUrl } from "@/lib/services/storage.service";
import { slugify } from "@/lib/slug";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  const folder = await db.storyFolder.findUnique({
    where: { id },
    include: { files: true },
  });
  if (!folder) return NextResponse.json({ error: "Not found" }, { status: 404 });

  try {
    const zip = new JSZip();
    let missing = 0;
    await Promise.all(
      folder.files.map(async (file) => {
        try {
          const buffer = await readFromUrl(file.storagePath);
          zip.file(file.relativePath, buffer);
        } catch (err) {
          missing += 1;
          logger.warn(
            { folderId: folder.id, fileId: file.id, url: file.storagePath, err: err instanceof Error ? err.message : String(err) },
            "blob fetch failed during zip",
          );
        }
      }),
    );
    if (folder.notes) zip.file("notes.txt", folder.notes);

    if (zip.length === 0 || (zip.length === (folder.notes ? 1 : 0) && folder.files.length > 0)) {
      return NextResponse.json(
        { error: "All files in this folder are missing from blob storage. Re-upload required." },
        { status: 410 },
      );
    }

    const zipBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    const body = new Blob([zipBytes as BlobPart], { type: "application/zip" });
    const baseName = slugify(folder.name) || "story";

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${baseName}.zip"`,
        "Content-Length": String(zipBytes.byteLength),
        "X-Missing-Files": String(missing),
      },
    });
  } catch (err) {
    return serverError(err);
  }
}
