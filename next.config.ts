import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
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
