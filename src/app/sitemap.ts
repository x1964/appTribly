import type { MetadataRoute } from "next";

const PRODUCTION_ORIGIN = "https://triblly.vercel.app";

/**
 * The marketing landing page is the only route that is both public and
 * intended for search discovery. Product routes require an authenticated
 * session and must not expose member or workspace URLs to crawlers.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: PRODUCTION_ORIGIN }];
}
