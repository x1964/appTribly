import "server-only";

import { cache } from "react";
import type { MemberCountRead } from "@/features/marketing/rules";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The public member count.
 *
 * It reads one aggregate through `platform_member_count()` (0050), a
 * `security definer` function that returns a single bigint. The cookie-bound
 * client is used like everywhere else: the function's own grants decide that an
 * anonymous visitor may call it, and no profile row is readable by that visitor.
 *
 * There is deliberately **no cross-request cache**. The only Supabase client in
 * the product is cookie-bound, so it cannot run inside a `use cache` scope, and
 * a process-local counter would be a stale number pretending to be current.
 * Instead the count is re-read on each request, inside the `<Suspense>` boundary
 * the marketing page owns, and the interface never calls it "live".
 *
 * `cache()` still deduplicates the call within one render pass, so a second use
 * on the same page would not issue a second RPC.
 */
export const getPlatformMemberCount = cache(async (): Promise<MemberCountRead> => {
  // The landing page is public and must render on a machine without `.env.local`
  // (the same rule every other page follows). No number is shown then.
  if (!isSupabaseConfigured()) {
    return { count: null, failed: false, unsupported: false };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("platform_member_count");

  if (error) {
    const unsupported = isMissingFunction(error);
    if (!unsupported) {
      console.error("[marketing] failed to read the platform member count:", error.message);
    }
    return { count: null, failed: !unsupported, unsupported };
  }

  const count = typeof data === "number" ? data : Number(data);
  if (!Number.isFinite(count) || count < 0) {
    console.error("[marketing] platform_member_count returned a non-numeric value");
    return { count: null, failed: true, unsupported: false };
  }

  return { count, failed: false, unsupported: false };
});

function isMissingFunction(error: { code?: string; message?: string }): boolean {
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    Boolean(error.message && /could not find the function|does not exist/i.test(error.message))
  );
}
