import type { MetadataRoute } from "next";

const PRODUCTION_ORIGIN = "https://triblly.vercel.app";

/**
 * The public marketing pages are the only routes that are both public and
 * intended for search discovery. Product routes require an authenticated
 * session and must not expose member or workspace URLs to crawlers.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/privacy", "/terms", "/contact"].map((path) => ({
    url: `${PRODUCTION_ORIGIN}${path === "/" ? "" : path}`,
  }));
}
