import "server-only";
import { createClient as createDeliveryClient, type ContentfulClientApi } from "contentful";
import { createClient as createManagementClient, type PlainClientAPI } from "contentful-management";
import { env } from "@/lib/env";

export const CONTENT_TYPE = {
  story: "article",
  seo: "seoInclude",
  category: "storiesCategories",
} as const;

function requireSpace(): { spaceId: string; environmentId: string } {
  if (!env.CONTENTFUL_SPACE_ID) throw new Error("CONTENTFUL_SPACE_ID is not set");
  return { spaceId: env.CONTENTFUL_SPACE_ID, environmentId: env.CONTENTFUL_ENVIRONMENT };
}

export const cmaScope = requireSpace;

let _cma: PlainClientAPI | null = null;
export function cma(): PlainClientAPI {
  if (!env.CONTENTFUL_MANAGEMENT_TOKEN) throw new Error("CONTENTFUL_MANAGEMENT_TOKEN is not set");
  const scope = requireSpace();
  if (!_cma) {
    _cma = createManagementClient(
      { accessToken: env.CONTENTFUL_MANAGEMENT_TOKEN },
      { type: "plain", defaults: { spaceId: scope.spaceId, environmentId: scope.environmentId } }
    );
  }
  return _cma;
}

let _cda: ContentfulClientApi<undefined> | null = null;
export function cda(): ContentfulClientApi<undefined> {
  const scope = requireSpace();
  if (!env.CONTENTFUL_DELIVERY_TOKEN) throw new Error("CONTENTFUL_DELIVERY_TOKEN is not set");
  if (!_cda) {
    _cda = createDeliveryClient({
      space: scope.spaceId,
      environment: scope.environmentId,
      accessToken: env.CONTENTFUL_DELIVERY_TOKEN,
    });
  }
  return _cda;
}

export function isContentfulConfigured(): boolean {
  return Boolean(
    env.CONTENTFUL_SPACE_ID &&
      env.CONTENTFUL_ENVIRONMENT &&
      env.CONTENTFUL_MANAGEMENT_TOKEN &&
      env.CONTENTFUL_DELIVERY_TOKEN
  );
}
