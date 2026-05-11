import { NextResponse, type NextRequest } from "next/server";
import JSZip from "jszip";
import { db } from "@/lib/db";
import { requireSession, serverError } from "@/lib/api";
import { readFile } from "@/lib/services/storage.service";
import { slugify } from "@/lib/slug";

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
    for (const file of folder.files) {
      const buffer = await readFile(folder.id, file.relativePath).catch(() => null);
      if (!buffer) continue;
      zip.file(file.relativePath, buffer);
    }
    if (folder.notes) zip.file("notes.txt", folder.notes);

    const zipBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    const baseName = slugify(folder.name) || "story";

    return new NextResponse(zipBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${baseName}.zip"`,
        "Content-Length": String(zipBuffer.length),
      },
    });
  } catch (err) {
    return serverError(err);
  }
}
