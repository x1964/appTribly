import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Unit/integration test configuration.
 *
 * Only pure TypeScript modules (domain rules, validation schemas, formatters,
 * query builders) are covered here. Anything that talks to Supabase is either
 * covered by the Playwright suite or explicitly documented as untested, so the
 * unit suite stays hermetic and fast.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    reporters: ["default"],
  },
});
