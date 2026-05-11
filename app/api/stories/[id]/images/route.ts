import { NextResponse, type NextRequest } from "next/server";
import { requirePermission, serverError } from "@/lib/api";
import { ingestUpload } from "@/lib/services/image.service";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("story:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const isHero = formData.get("isHero") === "true";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File too large (max 20MB)" }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const images = await ingestUpload({
      buffer,
      filename: file.name,
      mime: file.type,
      storyId: id,
      isHero,
    });

    return NextResponse.json({ images }, { status: 201 });
  } catch (err) {
    return serverError(err);
  }
}
