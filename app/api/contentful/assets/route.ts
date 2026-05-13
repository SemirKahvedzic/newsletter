import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { cma, isContentfulConfigured } from "@/lib/contentful";
import { uploadAsset } from "@/lib/contentful-write";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 60;

const LOCALE = "en-US";
const PAGE_SIZE = 24;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const listQuerySchema = z.object({
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export async function GET(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  if (!isContentfulConfigured()) {
    return NextResponse.json({ error: "Contentful is not configured" }, { status: 503 });
  }

  let query: z.infer<typeof listQuerySchema>;
  try {
    query = listQuerySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  } catch (err) {
    return badRequest(err);
  }

  try {
    const skip = (query.page - 1) * PAGE_SIZE;
    const cfQuery: Record<string, unknown> = {
      mimetype_group: "image",
      order: "-sys.updatedAt",
      limit: PAGE_SIZE,
      skip,
    };
    if (query.q) cfQuery.query = query.q;

    const client = await cma();
    const result = await client.asset.getMany({ query: cfQuery });

    const items = result.items
      .map((asset) => {
        const fileField = asset.fields.file as Record<string, { url?: string; contentType?: string }> | undefined;
        const titleField = asset.fields.title as Record<string, string> | undefined;
        const file = fileField?.[LOCALE] ?? (fileField ? Object.values(fileField)[0] : undefined);
        const title = titleField?.[LOCALE] ?? (titleField ? Object.values(titleField)[0] : "");
        if (!file?.url) return null;
        return { id: asset.sys.id, url: file.url, title, contentType: file.contentType };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return NextResponse.json({
      items,
      total: result.total,
      page: query.page,
      pageSize: PAGE_SIZE,
      totalPages: Math.max(1, Math.ceil(result.total / PAGE_SIZE)),
    });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "Asset list failed");
    return serverError(err);
  }
}

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  if (!isContentfulConfigured()) {
    return NextResponse.json({ error: "Contentful is not configured" }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch (err) {
    return badRequest(err);
  }

  const file = form.get("image");
  const title = form.get("title");

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Missing image file" }, { status: 400 });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: `Image exceeds ${MAX_IMAGE_BYTES} bytes` }, { status: 413 });
  }
  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "Uploaded file is not an image" }, { status: 400 });
  }

  const titleStr = typeof title === "string" && title.trim() ? title.trim() : file.name;

  try {
    const asset = await uploadAsset({ file, title: titleStr, publish: true });
    return NextResponse.json(asset, { status: 201 });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "Asset upload failed");
    return serverError(err);
  }
}
