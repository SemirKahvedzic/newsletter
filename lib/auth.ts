import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import type { Role } from "@prisma/client";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      image?: string | null;
      role: Role;
    };
  }

  interface User {
    role: Role;
  }
}

type AppJwt = { userId?: string; role?: Role; lastSeenWrittenAt?: number; [key: string]: unknown };

// Debounce DB writes for lastSeenAt. Anything shorter trades DB load for resolution,
// and the Users page bucket boundary is 5 min anyway ("online now" indicator).
const LAST_SEEN_WRITE_INTERVAL_MS = 5 * 60 * 1000;

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Credentials provider requires JWT sessions — the Prisma adapter is intentionally omitted
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const user = await db.user.findUnique({ where: { email: email.toLowerCase().trim() } });
        if (!user || !user.hashedPassword) return null;

        const ok = await bcrypt.compare(password, user.hashedPassword);
        if (!ok) {
          logger.info({ email }, "auth: bad password");
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      const t = token as AppJwt;
      if (user) {
        t.userId = user.id;
        t.role = (user as { role?: Role }).role;
        t.lastSeenWrittenAt = 0; // force first write below
      }
      // On profile update, re-fetch role so demotions take effect within the JWT lifetime
      if (trigger === "update" && typeof t.userId === "string") {
        const fresh = await db.user.findUnique({ where: { id: t.userId } });
        if (fresh) t.role = fresh.role;
      }

      // Debounced lastSeenAt write — at most once per LAST_SEEN_WRITE_INTERVAL_MS
      if (typeof t.userId === "string") {
        const now = Date.now();
        const last = typeof t.lastSeenWrittenAt === "number" ? t.lastSeenWrittenAt : 0;
        if (now - last > LAST_SEEN_WRITE_INTERVAL_MS) {
          try {
            await db.user.update({
              where: { id: t.userId },
              data: { lastSeenAt: new Date(now) },
            });
            t.lastSeenWrittenAt = now;
          } catch (err) {
            // Don't break auth on a heartbeat failure (e.g. user was just deleted)
            logger.warn({ err: err instanceof Error ? err.message : String(err), userId: t.userId }, "lastSeenAt update failed");
          }
        }
      }
      return t;
    },
    async session({ session, token }) {
      const t = token as AppJwt;
      if (session.user && typeof t.userId === "string" && t.role) {
        session.user.id = t.userId;
        session.user.role = t.role;
      }
      return session;
    },
  },
});
