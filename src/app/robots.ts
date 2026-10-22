import type { MetadataRoute } from "next";

const PRODUCTION_ORIGIN = "https://triblly.vercel.app";

/**
 * Robots directives guide crawlers; the proxy, server guards, and RLS remain
 * responsible for access control. Only the public marketing page is intended
 * for indexing at this time.
 *
 * A member's profile now lives at `/<username>`, which cannot be listed here
 * without blocking the whole site. Those two routes (the short address and the
 * `/members/<username>` alias) declare `robots: { index: false }` in their own
 * metadata instead.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/account/",
        "/admin/",
        "/auth/",
        "/dashboard/",
        "/discover/",
        "/events/",
        "/feedback/",
        "/feed/",
        "/connections/",
        "/forgot-password",
        "/irl/",
        "/login",
        "/members/",
        "/messages/",
        "/onboarding/",
        "/reset-password",
        "/sessions/",
        "/settings/",
        "/sign-up",
        "/tribes/",
      ],
    },
    sitemap: `${PRODUCTION_ORIGIN}/sitemap.xml`,
  };
}
