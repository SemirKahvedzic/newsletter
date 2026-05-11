import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { deleteFolder as deleteFolderService } from "@/lib/services/folder.service";

export const runtime = "nodejs";

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  const folder = await db.storyFolder.findUnique({
    where: { id },
    include: {
      owner: { select: { name: true, email: true } },
      files: { orderBy: [{ kind: "asc" }, { relativePath: "asc" }] },
    },
  });

  if (!folder) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ folder });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const input = patchSchema.parse(await req.json());
    const folder = await db.storyFolder.update({
      where: { id },
      data: { name: input.name, notes: input.notes ?? undefined },
    });
    return NextResponse.json({ folder });
  } catch (err) {
    return badRequest(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    await deleteFolderService(id);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
