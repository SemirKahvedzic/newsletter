import "server-only";
import { cookies } from "next/headers";
import { createClient as createDeliveryClient, type ContentfulClientApi } from "contentful";
import { createClient as createManagementClient, type PlainClientAPI } from "contentful-management";
import { env } from "@/lib/env";

export const CONTENT_TYPE = {
  story: "article",
  seo: "seoInclude",
  category: "storiesCategories",
} as const;

export const ENVIRONMENT_COOKIE = "contentful-env";

function requireSpaceId(): string {
  if (!env.CONTENTFUL_SPACE_ID) throw new Error("CONTENTFUL_SPACE_ID is not set");
  return env.CONTENTFUL_SPACE_ID;
}

/** Cached list of valid environment IDs for this space. Refreshed lazily. */
let _envIdsCache: { ids: Set<string>; fetchedAt: number } | null = null;
const ENV_CACHE_TTL_MS = 5 * 60 * 1000;

async function getValidEnvironmentIds(): Promise<Set<string>> {
  const now = Date.now();
  if (_envIdsCache && now - _envIdsCache.fetchedAt < ENV_CACHE_TTL_MS) {
    return _envIdsCache.ids;
  }
  if (!env.CONTENTFUL_MANAGEMENT_TOKEN) {
    // Without a CMA token we can't introspect — fall back to "trust whatever".
    return new Set();
  }
  try {
    const client = createManagementClient(
      { accessToken: env.CONTENTFUL_MANAGEMENT_TOKEN },
      { type: "plain", defaults: { spaceId: requireSpaceId() } }
    );
    const result = await client.environment.getMany({ spaceId: requireSpaceId() });
    const ids = new Set(result.items.map((e) => e.sys.id));
    _envIdsCache = { ids, fetchedAt: now };
    return ids;
  } catch {
    return new Set();
  }
}

export async function listEnvironments(): Promise<{ id: string; status: string }[]> {
  if (!env.CONTENTFUL_MANAGEMENT_TOKEN) return [];
  const client = createManagementClient(
    { accessToken: env.CONTENTFUL_MANAGEMENT_TOKEN },
    { type: "plain", defaults: { spaceId: requireSpaceId() } }
  );
  const result = await client.environment.getMany({ spaceId: requireSpaceId() });
  return result.items.map((e) => ({
    id: e.sys.id,
    status: (e.sys.status as { sys?: { id?: string } } | undefined)?.sys?.id ?? "unknown",
  }));
}

export async function currentEnvironmentId(): Promise<string> {
  const fallback = env.CONTENTFUL_ENVIRONMENT;
  try {
    const cookieStore = await cookies();
    const fromCookie = cookieStore.get(ENVIRONMENT_COOKIE)?.value;
    if (!fromCookie) return fallback;
    const valid = await getValidEnvironmentIds();
    // If we couldn't fetch the list, trust the cookie (server validates at write time).
    if (valid.size === 0) return fromCookie;
    return valid.has(fromCookie) ? fromCookie : fallback;
  } catch {
    return fallback;
  }
}

export async function cmaScope(): Promise<{ spaceId: string; environmentId: string }> {
  return { spaceId: requireSpaceId(), environmentId: await currentEnvironmentId() };
}

export async function cma(): Promise<PlainClientAPI> {
  if (!env.CONTENTFUL_MANAGEMENT_TOKEN) throw new Error("CONTENTFUL_MANAGEMENT_TOKEN is not set");
  const scope = await cmaScope();
  return createManagementClient(
    { accessToken: env.CONTENTFUL_MANAGEMENT_TOKEN },
    { type: "plain", defaults: { spaceId: scope.spaceId, environmentId: scope.environmentId } }
  );
}

export async function cda(): Promise<ContentfulClientApi<undefined>> {
  if (!env.CONTENTFUL_DELIVERY_TOKEN) throw new Error("CONTENTFUL_DELIVERY_TOKEN is not set");
  const scope = await cmaScope();
  return createDeliveryClient({
    space: scope.spaceId,
    environment: scope.environmentId,
    accessToken: env.CONTENTFUL_DELIVERY_TOKEN,
  });
}

export async function isEnvironmentValid(envId: string): Promise<boolean> {
  const valid = await getValidEnvironmentIds();
  if (valid.size === 0) return true; // unable to verify — trust caller
  return valid.has(envId);
}

export function isContentfulConfigured(): boolean {
  return Boolean(
    env.CONTENTFUL_SPACE_ID &&
      env.CONTENTFUL_ENVIRONMENT &&
      env.CONTENTFUL_MANAGEMENT_TOKEN &&
      env.CONTENTFUL_DELIVERY_TOKEN
  );
}
