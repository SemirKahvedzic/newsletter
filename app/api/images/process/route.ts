import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { processImage, type OutputFormat } from "@/lib/services/image-process.service";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB per image

const optsSchema = z.object({
  format: z.enum(["auto", "jpeg", "png", "webp", "avif"]).default("auto"),
  maxWidth: z.coerce.number().int().nonnegative().optional(),
  maxHeight: z.coerce.number().int().nonnegative().optional(),
  crop: z
    .object({
      x: z.coerce.number().nonnegative(),
      y: z.coerce.number().nonnegative(),
      width: z.coerce.number().positive(),
      height: z.coerce.number().positive(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  try {
    const form = await req.formData();
    const file = form.get("file");
    const optsRaw = form.get("opts");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File too large (max 25 MB)" }, { status: 413 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "File is empty" }, { status: 400 });
    }
    if (!file.type.startsWith("image/") && !file.name.match(/\.(jpe?g|png|webp|avif|gif|tiff?|heic|heif)$/i)) {
      return NextResponse.json({ error: `Unsupported type: ${file.type || "unknown"}` }, { status: 415 });
    }

    const parsedOpts =
      typeof optsRaw === "string" && optsRaw.length > 0
        ? optsSchema.parse(JSON.parse(optsRaw))
        : optsSchema.parse({});

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await processImage({ buffer, mime: file.type, opts: parsedOpts as never });

    return new NextResponse(result.buffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": result.mime,
        "Content-Length": String(result.bytes),
        "X-Image-Width": String(result.width),
        "X-Image-Height": String(result.height),
        "X-Image-Bytes": String(result.bytes),
        "X-Image-Format": result.format,
        // Reflect the original size so the client can compute savings
        "X-Original-Bytes": String(buffer.length),
      },
    });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
