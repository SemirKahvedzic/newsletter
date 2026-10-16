import { NextResponse } from "next/server";
import { requireSession, serverError } from "@/lib/api";
import { deleteLibraryImage, isImageLibraryConfigured } from "@/lib/image-library";

export const runtime = "nodejs";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ key: string }> }
) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  if (!isImageLibraryConfigured()) {
    return NextResponse.json({ error: "Image library is not configured" }, { status: 503 });
  }
  try {
    const { key } = await params;
    await deleteLibraryImage(decodeURIComponent(key));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
