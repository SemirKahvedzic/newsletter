import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { can, type Action } from "@/lib/permissions";
import type { Session } from "next-auth";

export type AuthedSession = Session & { user: NonNullable<Session["user"]> };

export async function requireSession(): Promise<AuthedSession | NextResponse> {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return session as AuthedSession;
}

export async function requirePermission(action: Action): Promise<AuthedSession | NextResponse> {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  if (!can(session.user.role, action)) {
    return NextResponse.json({ error: "Forbidden", action }, { status: 403 });
  }
  return session;
}

export function badRequest(error: unknown): NextResponse {
  if (error instanceof z.ZodError) {
    return NextResponse.json({ error: "Invalid input", details: error.issues }, { status: 400 });
  }
  const message = error instanceof Error ? error.message : String(error);
  return NextResponse.json({ error: message }, { status: 400 });
}

export function serverError(error: unknown): NextResponse {
  const message = error instanceof Error ? error.message : String(error);
  return NextResponse.json({ error: message }, { status: 500 });
}
