import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requirePermission, badRequest } from "@/lib/api";
import { attachApprovedStories, reorderStories } from "@/lib/services/newsletter.service";
import { reorderSchema } from "@/lib/validators/newsletter";

export const runtime = "nodejs";

const attachSchema = z.object({ storyIds: z.array(z.string()).min(1).max(5) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const body = await req.json();
    const input = attachSchema.parse(body);
    const newsletter = await attachApprovedStories(id, input.storyIds);
    return NextResponse.json({ newsletter });
  } catch (err) {
    return badRequest(err);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const body = await req.json();
    const input = reorderSchema.parse(body);
    await reorderStories(id, input.order);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return badRequest(err);
  }
}
