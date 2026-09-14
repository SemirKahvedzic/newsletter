import { env } from "@/lib/env";

/**
 * Absolute base URL this deployment is reachable at.
 *
 * Lives on its own rather than inside the email module so the root layout can
 * use it for `metadataBase` without pulling the Resend SDK into every page.
 */
const isLocal = (url: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url);

export function appBaseUrl(): string {
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL;

  const candidates = [
    env.APP_URL,
    env.NEXT_PUBLIC_APP_URL,
    vercel ? `https://${vercel}` : undefined,
    env.AUTH_URL,
  ].filter((u): u is string => Boolean(u));

  // A localhost value left over in a deployed environment would send every
  // email link and social-card URL to a host nobody can reach, so in production
  // those are skipped in favour of the next candidate.
  const usable =
    env.NODE_ENV === "production" ? candidates.filter((u) => !isLocal(u)) : candidates;

  return usable[0] ?? candidates[0] ?? "http://localhost:3000";
}

/** Absolute URL for a path within this app. */
export function appUrl(path = "/"): string {
  return new URL(path, appBaseUrl()).toString();
}
