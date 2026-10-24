import type { FavoriteKind } from "@/lib/constants";
import type { FavoriteSearchResult } from "@/features/favorites/types";

/**
 * Provider payload → favourite shape.
 *
 * Pure functions, deliberately separate from the `fetch` calls: every provider
 * returns a slightly different document, and this is the part worth testing
 * without a network or a credential. A missing author, a missing poster, a
 * truncated date and a result without an id are all normal inputs here, not
 * exceptions.
 *
 * Nothing is invented. A field the provider did not send becomes null, and the
 * caller decides how to draw that. A result without a stable id is dropped: a
 * favourite without one could never be de-duplicated or linked back.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function asId(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return asString(value);
}

function httpsOrNull(value: unknown): string | null {
  const raw = asString(value);
  if (!raw) return null;
  const candidate = raw.startsWith("http://") ? `https://${raw.slice(7)}` : raw;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** The four digits of an ISO-ish date, if the provider sent a believable one. */
function yearFromDate(value: unknown): number | null {
  const raw = asString(value);
  if (!raw) return null;
  const match = /^(\d{4})/.exec(raw);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  return year >= 1800 && year <= 2200 ? year : null;
}

function shortText(value: string | null, limit = 200): string | null {
  if (!value) return null;
  return value.length > limit ? value.slice(0, limit) : value;
}

/* ---------------------------------------------------------------------------
 * Google Books — volumes.list
 * ------------------------------------------------------------------------ */

export function mapGoogleBooksVolumes(payload: unknown): FavoriteSearchResult[] {
  const root = asRecord(payload);
  if (!root) return [];

  const seen = new Set<string>();
  const results: FavoriteSearchResult[] = [];

  for (const item of asArray(root.items)) {
    const entry = asRecord(item);
    const info = asRecord(entry?.volumeInfo);
    const id = asId(entry?.id);
    const title = asString(info?.title);
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);

    const authors = asArray(info?.authors)
      .map((author) => asString(author))
      .filter((author): author is string => Boolean(author));
    const links = asRecord(info?.imageLinks);

    results.push({
      provider: "google_books",
      providerId: id,
      kind: "book",
      title: shortText(title) ?? title,
      credit: shortText(authors.length > 0 ? authors.join(", ") : null),
      year: yearFromDate(info?.publishedDate),
      endYear: null,
      imageUrl: httpsOrNull(links?.thumbnail) ?? httpsOrNull(links?.smallThumbnail),
      externalUrl:
        httpsOrNull(info?.infoLink) ??
        `https://books.google.com/books?id=${encodeURIComponent(id)}`,
    });
  }

  return results;
}

/* ---------------------------------------------------------------------------
 * YouTube Data API v3 — search.list + channels.list
 * ------------------------------------------------------------------------ */

export type YouTubeSearchHit = {
  providerId: string;
  title: string;
  imageUrl: string | null;
  externalUrl: string;
};

/**
 * The channel rows from `search.list`.
 *
 * A search result can be a video, a playlist or a channel even when `type` is
 * pinned, so anything without `id.channelId` is dropped rather than guessed at.
 */
export function mapYouTubeSearch(payload: unknown): YouTubeSearchHit[] {
  const root = asRecord(payload);
  if (!root) return [];

  const seen = new Set<string>();
  const hits: YouTubeSearchHit[] = [];

  for (const item of asArray(root.items)) {
    const entry = asRecord(item);
    const id = asRecord(entry?.id);
    const snippet = asRecord(entry?.snippet);
    const channelId = asString(id?.channelId);
    const title = asString(snippet?.channelTitle) ?? asString(snippet?.title);
    if (!channelId || !title || seen.has(channelId)) continue;
    seen.add(channelId);

    const thumbnails = asRecord(snippet?.thumbnails);
    const image =
      httpsOrNull(asRecord(thumbnails?.high)?.url) ??
      httpsOrNull(asRecord(thumbnails?.medium)?.url) ??
      httpsOrNull(asRecord(thumbnails?.default)?.url);

    hits.push({
      providerId: channelId,
      title: shortText(title) ?? title,
      imageUrl: image,
      externalUrl: `https://www.youtube.com/channel/${encodeURIComponent(channelId)}`,
    });
  }

  return hits;
}

/**
 * Fold the handle from `channels.list` into the search hits.
 *
 * The search endpoint returns no `customUrl`, and the handle is what the design
 * reference draws under a channel. One extra request for up to ten ids is
 * cheaper than a second search, and a failure to enrich is not a failed search:
 * the channels are still real, they simply have no handle to show.
 */
export function mergeYouTubeChannels(
  hits: YouTubeSearchHit[],
  channelsPayload: unknown,
): FavoriteSearchResult[] {
  const root = asRecord(channelsPayload);
  const handles = new Map<string, string>();

  for (const item of asArray(root?.items)) {
    const entry = asRecord(item);
    const id = asId(entry?.id);
    const snippet = asRecord(entry?.snippet);
    const customUrl = asString(snippet?.customUrl);
    if (!id || !customUrl) continue;
    handles.set(id, customUrl.startsWith("@") ? customUrl : `@${customUrl}`);
  }

  return hits.map((hit) => ({
    provider: "youtube",
    providerId: hit.providerId,
    kind: "channel",
    title: hit.title,
    credit: shortText(handles.get(hit.providerId) ?? null),
    year: null,
    endYear: null,
    imageUrl: hit.imageUrl,
    externalUrl: hit.externalUrl,
  }));
}

/* ---------------------------------------------------------------------------
 * TMDB — search/movie and search/tv
 * ------------------------------------------------------------------------ */

export function mapTmdbResults(payload: unknown, kind: "movie" | "show"): FavoriteSearchResult[] {
  const root = asRecord(payload);
  if (!root) return [];

  const seen = new Set<string>();
  const results: FavoriteSearchResult[] = [];

  for (const item of asArray(root.results)) {
    const entry = asRecord(item);
    const id = asId(entry?.id);
    const title =
      kind === "movie"
        ? (asString(entry?.title) ?? asString(entry?.original_title))
        : (asString(entry?.name) ?? asString(entry?.original_name));
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);

    const posterPath = asString(entry?.poster_path);
    const poster =
      posterPath && posterPath.startsWith("/")
        ? httpsOrNull(`https://image.tmdb.org/t/p/w342${posterPath}`)
        : null;

    results.push({
      provider: "tmdb",
      providerId: id,
      kind,
      title: shortText(title) ?? title,
      credit: null,
      year: yearFromDate(kind === "movie" ? entry?.release_date : entry?.first_air_date),
      // The search response has no last-air date. Null therefore means unknown,
      // not "still running"; formatFavoriteYears treats a TMDB show that way.
      endYear: null,
      imageUrl: poster,
      externalUrl: `https://www.themoviedb.org/${kind === "movie" ? "movie" : "tv"}/${encodeURIComponent(id)}`,
    });
  }

  return results;
}

/** The kind a provider fills, narrowed for the shared normaliser. */
export type ProviderKind = Extract<FavoriteKind, "book" | "channel" | "movie" | "show">;
