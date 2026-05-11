import { NextResponse, type NextRequest } from "next/server";
import { requirePermission, serverError } from "@/lib/api";
import { sendProduction } from "@/lib/services/email.service";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:send");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const result = await sendProduction(id);
    return NextResponse.json(result);
  } catch (err) {
    return serverError(err);
  }
}
