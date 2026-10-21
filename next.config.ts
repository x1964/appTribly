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
  "img-src 'self' blob: data: https://*.supabase.co",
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
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  experimental: {
    agentFeedback: true,
    /**
     * A profile picture is capped at 2 MiB (AVATAR_MAX_BYTES) plus the 10–20 KB
     * that `multipart/form-data` adds for boundaries and part headers, which is
     * over the 1 MiB default for Server Action bodies. The bucket and the Zod
     * schema enforce the real limit; this only has to be large enough for a
     * request that is going to be accepted.
     */
    serverActions: {
      bodySizeLimit: "3mb",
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
