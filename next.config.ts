import type { NextConfig } from "next";

/**
 * Defense in depth for the browser boundary. The application still validates
 * every write on the server and in RLS, but this prevents a markup injection
 * from loading arbitrary active content, embedding the product, or submitting
 * a form off-site.
 *
 * Next emits inline bootstrap markup for App Router pages, so a nonce-based
 * policy would require making the currently static/PPR routes dynamic. Keep
 * the application's rendering model intact while limiting all other resource
 * classes to the origins it actually uses.
 */
// React's development error overlay reconstructs call stacks with `eval()`.
// Keep that exception local to `next dev`: production bundles do not need it,
// and production CSP must continue to forbid dynamically evaluated scripts.
const SCRIPT_SOURCES = [
  "'self'",
  "'unsafe-inline'",
  ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []),
].join(" ");

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  // `img-src` names the catalogue artwork hosts the profile shelves draw
  // (Google Books covers, YouTube channel pictures, TMDB posters). They are
  // read-only images, linked through `next/image` with `unoptimized`, and the
  // database only ever stores the https URL it was given.
  "img-src 'self' blob: data: https://*.supabase.co https://books.google.com https://books.googleusercontent.com https://yt3.ggpht.com https://i.ytimg.com https://image.tmdb.org",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://vitals.vercel-insights.com",
  "font-src 'self'",
  // Next.js App Router currently needs inline bootstrap scripts and styles.
  `script-src ${SCRIPT_SOURCES}`,
  "style-src 'self' 'unsafe-inline'",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        // Preserve the existing App Router implementation while publishing the
        // product's connection vocabulary in every visible URL.
        source: "/connections/:path*",
        destination: "/friends/:path*",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            // Geolocation is allowed for this origin only, and only after the
            // member presses "Use my current location" (the IRL city step).
            value: "camera=(), microphone=(), geolocation=(self)",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  experimental: {
    agentFeedback: true,
    /*
     * Records that this project received Next's security upgrade to 16.4.6 for
     * the published 16.4.2 advisory. Set by `next upgrade --agent=security`.
     */
    agentUpgrade: "security",
    /**
     * A profile picture is capped at 2 MiB (AVATAR_MAX_BYTES) plus the 10–20 KB
     * that `multipart/form-data` adds for boundaries and part headers, which is
     * over the 1 MiB default for Server Action bodies. A post may carry four
     * pictures of up to 2 MiB each (POST_IMAGE_MAX_BYTES), so the body of one
     * publish is up to 8 MiB plus the parts of the form around it.
     *
     * The limit is deliberately larger than any single file: the Server Action
     * checks the count, the type and the size of every picture it is given, and
     * the bucket refuses anything it does not accept, so a bigger body limit
     * cannot make the product store more than it means to.
     */
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
