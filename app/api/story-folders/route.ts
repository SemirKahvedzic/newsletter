import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { createFolder } from "@/lib/services/folder.service";

export const runtime = "nodejs";

const createSchema = z.object({
  folderName: z.string().min(1).max(200),
});

export async function GET() {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  const folders = await db.storyFolder.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      owner: { select: { name: true, email: true } },
      files: { select: { id: true, kind: true, bytes: true } },
    },
  });

  const summary = folders.map((f) => ({
    id: f.id,
    name: f.name,
    slug: f.slug,
    notes: f.notes,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    owner: f.owner,
    fileCount: f.files.length,
    imageCount: f.files.filter((x) => x.kind === "IMAGE").length,
    documentCount: f.files.filter((x) => x.kind === "DOCUMENT").length,
    totalBytes: f.files.reduce((acc, x) => acc + x.bytes, 0),
  }));

  return NextResponse.json({ folders: summary });
}

/** Create an empty folder. Files are uploaded directly to Vercel Blob by the
 *  client, then registered via POST /api/story-folders/[id]/files. */
export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const input = createSchema.parse(await req.json());
    const folder = await createFolder({ name: input.folderName, ownerId: session.user.id });
    return NextResponse.json({ folder: { id: folder.id, slug: folder.slug } }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
