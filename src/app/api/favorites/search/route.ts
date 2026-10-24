import { NextResponse } from "next/server";
import { getViewer } from "@/features/auth/queries";
import { createRequestLimiter } from "@/features/favorites/providers/rate-limit";
import { searchFavorites } from "@/features/favorites/providers/search";
import {
  favoriteSearchParams,
  favoriteSearchQuerySchema,
} from "@/features/favorites/schemas";
import { FAVORITE_SEARCH } from "@/lib/constants";
import type { FavoriteSearchResponse } from "@/features/favorites/types";

/**
 * Provider-backed favourite search.
 *
 * Server-side only: the access token never reaches the browser, and the browser
 * never talks to Google or TMDB directly. The handler authenticates first,
 * validates and bounds the query, rate-limits per member, and then answers with
 * a structured status the editor can render honestly:
 *
 *   * `ok`           — real provider results.
 *   * `unconfigured` — the deployment has no credential for this catalogue.
 *   * `invalid`      — the query is too short, too long or the kind is unknown.
 *   * `rate-limited` — too many searches in a minute.
 *   * `error`        — the provider did not answer.
 *
 * A failure is never a 200 with invented results. The HTTP status mirrors the
 * meaning so a log or a proxy sees the same thing the editor does.
 */
const limiter = createRequestLimiter(FAVORITE_SEARCH.requestsPerMinute, 60_000);

export async function GET(request: Request): Promise<NextResponse<FavoriteSearchResponse>> {
  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return NextResponse.json(
      { status: "invalid", message: "Sign in again to search the catalogue." },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const parsed = favoriteSearchQuerySchema.safeParse(favoriteSearchParams(url.searchParams));
  if (!parsed.success) {
    return NextResponse.json(
      {
        status: "invalid",
        message: parsed.error.issues[0]?.message ?? "That search is not valid.",
      },
      { status: 400 },
    );
  }

  if (!limiter.allow(viewer.userId)) {
    return NextResponse.json(
      {
        status: "rate-limited",
        message: "Too many searches just now. Wait a moment, then try again.",
      },
      { status: 429, headers: { "retry-after": "60" } },
    );
  }

  const outcome = await searchFavorites(parsed.data.kind, parsed.data.q);

  if (outcome.status === "unconfigured") {
    return NextResponse.json(
      {
        status: "unconfigured",
        configured: false,
        provider: outcome.provider ?? "google_books",
        variable: outcome.variable,
      },
      { status: 503 },
    );
  }

  if (outcome.status === "error") {
    return NextResponse.json(
      { status: "error", message: "The catalogue could not be reached. Try again." },
      { status: 502 },
    );
  }

  return NextResponse.json(
    { status: "ok", results: outcome.results },
    { headers: { "cache-control": "private, max-age=60" } },
  );
}
