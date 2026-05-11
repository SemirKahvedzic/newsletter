import { NextResponse, type NextRequest } from "next/server";
import { requirePermission, badRequest } from "@/lib/api";
import { scheduleSchema } from "@/lib/validators/newsletter";
import { schedule } from "@/lib/services/newsletter.service";

export const runtime = "nodejs";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("newsletter:schedule");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const body = await req.json();
    const input = scheduleSchema.parse(body);
    const when = new Date(input.scheduledFor);
    if (when.getTime() <= Date.now()) {
      return NextResponse.json({ error: "scheduledFor must be in the future" }, { status: 400 });
    }
    const newsletter = await schedule(id, when);
    return NextResponse.json({ newsletter });
  } catch (err) {
    return badRequest(err);
  }
}
