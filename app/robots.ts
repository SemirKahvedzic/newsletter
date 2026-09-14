import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/app-url";

/**
 * This is a staff tool. Nothing in it should be indexed — not the dashboard,
 * which is behind a login anyway, and least of all the public routes: a
 * newsletter preview link is a private token and a shared social post is an
 * unpublished draft. Crawlers get a blanket disallow; the rich link previews
 * come from the Open Graph tags, which do not depend on indexing.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
    host: appUrl("/"),
  };
}
