import { NextResponse, type NextRequest } from "next/server";
import { requirePermission, serverError } from "@/lib/api";
import { renderAndPersist } from "@/lib/services/newsletter.service";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:edit");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const { html, text } = await renderAndPersist(id);
    return NextResponse.json({ html, text });
  } catch (err) {
    return serverError(err);
  }
}
