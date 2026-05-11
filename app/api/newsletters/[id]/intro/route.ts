import { NextResponse, type NextRequest } from "next/server";
import { requirePermission, serverError } from "@/lib/api";
import { generateIntro, renderAndPersist } from "@/lib/services/newsletter.service";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:generate-ai");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const intro = await generateIntro(id);
    await renderAndPersist(id);
    return NextResponse.json({ intro });
  } catch (err) {
    return serverError(err);
  }
}
