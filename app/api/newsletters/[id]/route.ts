import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requirePermission, badRequest, serverError } from "@/lib/api";
import { updateNewsletterSchema } from "@/lib/validators/newsletter";
import { renderAndPersist, getNewsletterWithStories } from "@/lib/services/newsletter.service";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const newsletter = await getNewsletterWithStories(id);
    return NextResponse.json({ newsletter });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const body = await req.json();
    const input = updateNewsletterSchema.parse(body);

    const existing = await db.newsletter.findUniqueOrThrow({ where: { id } });
    if (typeof input.version === "number" && input.version !== existing.version) {
      return NextResponse.json({ error: "Version conflict", currentVersion: existing.version }, { status: 409 });
    }

    const { version, ...rest } = input;
    await db.newsletter.update({
      where: { id },
      data: { ...rest, version: existing.version + 1 },
    });

    // Auto-rerender on intro/title/override changes
    if (input.introEn !== undefined || input.title !== undefined || input.htmlContentOverride !== undefined) {
      await renderAndPersist(id);
    }

    const newsletter = await getNewsletterWithStories(id);
    return NextResponse.json({ newsletter });
  } catch (err) {
    return badRequest(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:delete");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;
  try {
    await db.story.updateMany({
      where: { usedInNewsletterId: id },
      data: { usedInNewsletterId: null },
    });
    await db.newsletter.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
