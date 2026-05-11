import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requirePermission, badRequest, serverError } from "@/lib/api";
import { updateUserSchema } from "@/lib/validators/user";

export const runtime = "nodejs";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("user:manage");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const { id } = await params;

  try {
    const body = await req.json();
    const input = updateUserSchema.parse(body);

    const target = await db.user.findUnique({ where: { id } });
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });

    // Protected admin: cannot be demoted or renamed by anyone else
    if (target.protected && input.role && input.role !== target.role) {
      return NextResponse.json({ error: "The protected admin's role cannot be changed." }, { status: 403 });
    }

    const data: {
      name?: string;
      role?: typeof target.role;
      hashedPassword?: string;
    } = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.role !== undefined) data.role = input.role;
    if (input.password) data.hashedPassword = await bcrypt.hash(input.password, 10);

    const user = await db.user.update({
      where: { id },
      data,
      select: { id: true, email: true, name: true, role: true, protected: true, createdAt: true },
    });

    return NextResponse.json({ user });
  } catch (err) {
    return badRequest(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requirePermission("user:manage");
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  if (id === session.user.id) {
    return NextResponse.json({ error: "You cannot delete your own account." }, { status: 400 });
  }

  const target = await db.user.findUnique({ where: { id } });
  if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (target.protected) {
    return NextResponse.json({ error: "This user is protected and cannot be removed." }, { status: 403 });
  }

  try {
    // Re-assign any content the user owns to the deleter so we don't break FKs
    await db.$transaction([
      db.story.updateMany({ where: { authorId: id }, data: { authorId: session.user.id } }),
      db.story.updateMany({ where: { reviewerId: id }, data: { reviewerId: session.user.id } }),
      db.newsletter.updateMany({ where: { createdById: id }, data: { createdById: session.user.id } }),
      db.user.update({ where: { id }, data: { invitedById: null } }),
      db.user.updateMany({ where: { invitedById: id }, data: { invitedById: null } }),
      db.user.delete({ where: { id } }),
    ]);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return serverError(err);
  }
}
