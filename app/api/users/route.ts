import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requirePermission, badRequest, serverError } from "@/lib/api";
import { inviteUserSchema } from "@/lib/validators/user";

export const runtime = "nodejs";

export async function GET() {
  const sessionOrError = await requirePermission("user:manage");
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  const users = await db.user.findMany({
    orderBy: [{ protected: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      protected: true,
      createdAt: true,
      emailVerified: true,
      invitedBy: { select: { email: true, name: true } },
      _count: { select: { stories: true, storyFolders: true } },
    },
  });

  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const sessionOrError = await requirePermission("user:manage");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  try {
    const body = await req.json();
    const input = inviteUserSchema.parse(body);
    const email = input.email.toLowerCase().trim();

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "A user with that email already exists." }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(input.password, 10);
    const user = await db.user.create({
      data: {
        email,
        name: input.name ?? null,
        role: input.role,
        hashedPassword,
        emailVerified: new Date(),
        invitedById: session.user.id,
      },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    return badRequest(err);
  }
}
