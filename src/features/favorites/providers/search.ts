import {
  mapGoogleBooksVolumes,
  mapTmdbResults,
  mapYouTubeSearch,
  mergeYouTubeChannels,
  type YouTubeSearchHit,
} from "@/features/favorites/providers/mapping";
import { favoriteSearchAvailability, readSecret } from "@/features/favorites/providers/config";
import { FAVORITE_SEARCH, type FavoriteKind } from "@/lib/constants";
import type { FavoriteSearchResult } from "@/features/favorites/types";

/**
 * The server-side provider layer.
 *
 * One function decides which catalogue answers, calls it with a bounded query
 * and a timeout, and normalises the result. Secrets are read here and nowhere
 * else; the route handler never sees them, and no module under `providers/` is
 * imported by a client component.
 *
 * Results are cached for five minutes keyed by kind and lower-cased query.
 * Search metadata is public catalogue data and identical for every member, so
 * the cache is not a privacy surface — it is what stops a room full of members
 * typing "Dune" from spending ten YouTube quota units each. Failures are never
 * cached: a provider that was down should be retried, not remembered.
 */

type SearchOutcome =
  | { status: "ok"; results: FavoriteSearchResult[] }
  | { status: "unconfigured"; variable: string; provider: FavoriteSearchResult["provider"] }
  | { status: "error" };

type CacheEntry = { expiresAt: number; results: FavoriteSearchResult[] };

const CACHE_LIMIT = 200;
const cache = new Map<string, CacheEntry>();

export async function searchFavorites(kind: FavoriteKind, query: string): Promise<SearchOutcome> {
  const availability = favoriteSearchAvailability(kind);
  if (!availability.configured) {
    return {
      status: "unconfigured",
      variable: availability.variable,
      provider: availability.provider,
    };
  }

  const key = `${kind}:${query.trim().toLocaleLowerCase()}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { status: "ok", results: cached.results };
  }
  if (cached) cache.delete(key);

  const results = await callProvider(kind, query);
  if (results === null) return { status: "error" };

  remember(key, results);
  return { status: "ok", results: results.slice(0, FAVORITE_SEARCH.resultLimit) };
}

function remember(key: string, results: FavoriteSearchResult[]): void {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }

  cache.set(key, {
    results,
    expiresAt: Date.now() + FAVORITE_SEARCH.cacheSeconds * 1000,
  });
}

/** Null means the provider could not be reached; an empty array means it had no match. */
async function callProvider(kind: FavoriteKind, query: string): Promise<FavoriteSearchResult[] | null> {
  if (kind === "book") return searchGoogleBooks(query);
  if (kind === "channel") return searchYouTube(query);
  return searchTmdb(kind, query);
}

/* ---------------------------------------------------------------------------
 * HTTP
 * ------------------------------------------------------------------------ */

type JsonAnswer = { ok: true; json: unknown } | { ok: false };

async function getJson(url: URL, init?: RequestInit): Promise<JsonAnswer> {
  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(FAVORITE_SEARCH.timeoutMs),
      headers: {
        accept: "application/json",
        ...init?.headers,
      },
    });

    if (!response.ok) return { ok: false };
    return { ok: true, json: (await response.json()) as unknown };
  } catch {
    // A timeout, a DNS failure and a refused connection are the same fact to the
    // member: the catalogue did not answer. The detail is not logged with the
    // query, because a search is member behaviour and this log is not private.
    return { ok: false };
  }
}

/* ---------------------------------------------------------------------------
 * Google Books
 * ------------------------------------------------------------------------ */

async function searchGoogleBooks(query: string): Promise<FavoriteSearchResult[] | null> {
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.searchParams.set("q", query);
  url.searchParams.set("maxResults", String(FAVORITE_SEARCH.resultLimit));
  url.searchParams.set("printType", "books");

  const key = readSecret("GOOGLE_BOOKS_API_KEY");
  if (key) url.searchParams.set("key", key);

  const answer = await getJson(url);
  return answer.ok ? mapGoogleBooksVolumes(answer.json) : null;
}

/* ---------------------------------------------------------------------------
 * YouTube Data API v3
 * ------------------------------------------------------------------------ */

async function searchYouTube(query: string): Promise<FavoriteSearchResult[] | null> {
  const key = readSecret("YOUTUBE_DATA_API_KEY");
  if (!key) return null;

  const search = new URL("https://www.googleapis.com/youtube/v3/search");
  search.searchParams.set("part", "snippet");
  search.searchParams.set("type", "channel");
  search.searchParams.set("q", query);
  search.searchParams.set("maxResults", String(FAVORITE_SEARCH.resultLimit));
  search.searchParams.set("key", key);

  const searchAnswer = await getJson(search);
  if (!searchAnswer.ok) return null;

  const hits: YouTubeSearchHit[] = mapYouTubeSearch(searchAnswer.json);
  if (hits.length === 0) return [];

  const channels = new URL("https://www.googleapis.com/youtube/v3/channels");
  channels.searchParams.set("part", "snippet");
  channels.searchParams.set("id", hits.map((hit) => hit.providerId).join(","));
  channels.searchParams.set("maxResults", String(FAVORITE_SEARCH.resultLimit));
  channels.searchParams.set("key", key);

  const channelsAnswer = await getJson(channels);
  // A failed enrichment still leaves real channels: title, picture and link are
  // from the search response. Only the handle is missing.
  return mergeYouTubeChannels(hits, channelsAnswer.ok ? channelsAnswer.json : {});
}

/* ---------------------------------------------------------------------------
 * TMDB
 * ------------------------------------------------------------------------ */

async function searchTmdb(
  kind: Extract<FavoriteKind, "movie" | "show">,
  query: string,
): Promise<FavoriteSearchResult[] | null> {
  const token = readSecret("TMDB_READ_ACCESS_TOKEN");
  if (!token) return null;

  const url = new URL(`https://api.themoviedb.org/3/search/${kind === "movie" ? "movie" : "tv"}`);
  url.searchParams.set("query", query);
  url.searchParams.set("include_adult", "false");
  url.searchParams.set("language", "en-US");
  url.searchParams.set("page", "1");

  const answer = await getJson(url, {
    headers: { authorization: `Bearer ${token}` },
  });

  return answer.ok ? mapTmdbResults(answer.json, kind) : null;
}
