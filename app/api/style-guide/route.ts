import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, requirePermission, badRequest } from "@/lib/api";
import {
  getStyleGuide,
  STYLE_GUIDE_SINGLETON_ID,
} from "@/lib/prompts/styleGuide";

export const runtime = "nodejs";

const updateSchema = z.object({
  bodyRules: z.string().min(1).max(10000),
  titleCaseRules: z.string().min(1).max(5000),
});

// Anyone signed in can read the active rules (shown on the Translate page).
export async function GET() {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  const style = await getStyleGuide();
  return NextResponse.json({ style });
}

// Editing app-wide editorial rules is an ADMIN-only settings action.
export async function PATCH(req: NextRequest) {
  const sessionOrError = await requirePermission("settings:manage");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const input = updateSchema.parse(await req.json());
    const style = await db.styleGuide.upsert({
      where: { id: STYLE_GUIDE_SINGLETON_ID },
      update: {
        bodyRules: input.bodyRules,
        titleCaseRules: input.titleCaseRules,
        updatedById: session.user.id,
      },
      create: {
        id: STYLE_GUIDE_SINGLETON_ID,
        bodyRules: input.bodyRules,
        titleCaseRules: input.titleCaseRules,
        updatedById: session.user.id,
      },
    });

    return NextResponse.json({
      style: { bodyRules: style.bodyRules, titleCaseRules: style.titleCaseRules },
    });
  } catch (err) {
    return badRequest(err);
  }
}
