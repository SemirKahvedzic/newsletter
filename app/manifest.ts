import type { MetadataRoute } from "next";

/**
 * Mirrors the shape of Roarington World's own manifest (same theme and
 * background, same icon sizes) so an installed Editorial app sits alongside it
 * as visibly the same family of product.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Roarington Editorial",
    short_name: "Editorial",
    description:
      "Roarington's internal editorial workspace — translations, newsletter and social posts.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#000000",
    background_color: "#000000",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
