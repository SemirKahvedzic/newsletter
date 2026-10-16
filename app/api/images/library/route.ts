import { NextResponse, type NextRequest } from "next/server";
import { requireSession, badRequest, serverError } from "@/lib/api";
import {
  IMAGE_LIBRARY_LIMIT,
  isImageLibraryConfigured,
  listLibraryImages,
  pruneLibrary,
  uploadLibraryImage,
} from "@/lib/image-library";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BYTES = 25 * 1024 * 1024;

export async function GET() {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  if (!isImageLibraryConfigured()) {
    return NextResponse.json({ items: [], configured: false });
  }
  try {
    const items = await listLibraryImages();
    return NextResponse.json({ items: items.slice(0, IMAGE_LIBRARY_LIMIT), configured: true });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  if (!isImageLibraryConfigured()) {
    return NextResponse.json({ error: "Image library is not configured" }, { status: 503 });
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    const originalName = String(form.get("originalName") ?? "image");
    if (!(file instanceof File)) return badRequest(new Error("file is required"));
    if (file.size > MAX_BYTES) return badRequest(new Error("File too large"));

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadLibraryImage({
      body: buffer,
      contentType: file.type || "application/octet-stream",
      originalName,
    });
    const pruned = await pruneLibrary(IMAGE_LIBRARY_LIMIT);
    return NextResponse.json({ item: uploaded, pruned });
  } catch (err) {
    return serverError(err);
  }
}
