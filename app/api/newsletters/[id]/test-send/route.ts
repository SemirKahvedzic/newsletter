import { NextResponse, type NextRequest } from "next/server";
import { requirePermission, badRequest, serverError } from "@/lib/api";
import { testSendSchema } from "@/lib/validators/newsletter";
import { sendTest } from "@/lib/services/email.service";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:test-send");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const body = await req.json();
    const input = testSendSchema.parse(body);
    await sendTest(id, input.to);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && /Invalid input/i.test(err.message)) return badRequest(err);
    return serverError(err);
  }
}
