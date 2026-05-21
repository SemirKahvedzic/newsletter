import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { badRequest, serverError } from "@/lib/api";
import { canManageNewsletter } from "@/lib/newsletter/access";
import { logActivity } from "@/lib/activity/log";

export const runtime = "nodejs";

const createSchema = z.object({
  label: z.string().min(1).max(120).optional(),
  expiresAt: z
    .string()
    .datetime()
    .optional()
    .transform((v) => (v ? new Date(v) : null)),
});

function generateToken(): string {
  // 32 random bytes → 43-char base64url string, plenty of entropy
  return randomBytes(32).toString("base64url");
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id: newsletterId } = await params;

  try {
    const input = createSchema.parse(await req.json().catch(() => ({})));

    const access = await canManageNewsletter(newsletterId, session.user.id, session.user.role);
    if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });

    const newsletter = await db.newsletter.findUnique({
      where: { id: newsletterId },
      select: { title: true },
    });

    const link = await db.newsletterPreviewLink.create({
      data: {
        newsletterId,
        token: generateToken(),
        label: input.label ?? null,
        createdById: session.user.id,
        expiresAt: input.expiresAt,
      },
      select: { id: true, token: true, label: true, expiresAt: true, createdAt: true },
    });

    void logActivity({
      actorId: session.user.id,
      action: "CREATED",
      entity: "PREVIEW_LINK",
      entityId: link.id,
      entityLabel: `${newsletter?.title ?? "Newsletter"}${input.label ? ` — ${input.label}` : ""}`,
      metadata: { newsletterId, label: input.label ?? null },
    });

    return NextResponse.json({ link }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id: newsletterId } = await params;

  const access = await canManageNewsletter(newsletterId, session.user.id, session.user.role);
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.reason === "not_found" ? 404 : 403 });

  const links = await db.newsletterPreviewLink.findMany({
    where: { newsletterId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      token: true,
      label: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
      createdBy: { select: { name: true, email: true } },
      _count: { select: { comments: { where: { deletedAt: null } } } },
    },
  });

  return NextResponse.json({ links });
}
