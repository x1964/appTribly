import { describe, expect, it } from "vitest";
import {
  mapGoogleBooksVolumes,
  mapTmdbResults,
  mapYouTubeSearch,
  mergeYouTubeChannels,
} from "@/features/favorites/providers/mapping";
import { createRequestLimiter } from "@/features/favorites/providers/rate-limit";

/**
 * Provider payload → favourite shape.
 *
 * The fixtures below are trimmed copies of real responses, not invented data:
 * the point is that the mapper copes with what the catalogue actually sends,
 * including the fields it leaves out. No network and no credential is involved.
 */

describe("Google Books mapping", () => {
  const payload = {
    items: [
      {
        id: "zyTCAlFPjgYC",
        volumeInfo: {
          title: "Clean Code",
          authors: ["Robert C. Martin"],
          publishedDate: "2008-08-01",
          imageLinks: {
            thumbnail: "http://books.google.com/books/content?id=zyTCAlFPjgYC&printsec=frontcover",
          },
          infoLink: "https://books.google.com/books?id=zyTCAlFPjgYC",
        },
      },
    ],
  };

  it("maps a volume to the fields a favourite keeps", () => {
    const [book] = mapGoogleBooksVolumes(payload);

    expect(book).toMatchObject({
      provider: "google_books",
      providerId: "zyTCAlFPjgYC",
      kind: "book",
      title: "Clean Code",
      credit: "Robert C. Martin",
      year: 2008,
      endYear: null,
      externalUrl: "https://books.google.com/books?id=zyTCAlFPjgYC",
    });
  });

  it("upgrades the http thumbnail Google Books still returns", () => {
    const [book] = mapGoogleBooksVolumes(payload);
    expect(book.imageUrl).toMatch(/^https:\/\/books\.google\.com\//);
  });

  it("keeps a volume the catalogue had no author for, with no invented credit", () => {
    const [book] = mapGoogleBooksVolumes({
      items: [{ id: "abc", volumeInfo: { title: "Anon." } }],
    });

    expect(book.credit).toBeNull();
    expect(book.year).toBeNull();
    expect(book.imageUrl).toBeNull();
    // No infoLink either, so the id builds the public page instead of guessing a title.
    expect(book.externalUrl).toBe("https://books.google.com/books?id=abc");
  });

  it("drops a result with no id, which could never be de-duplicated", () => {
    expect(
      mapGoogleBooksVolumes({ items: [{ volumeInfo: { title: "No identifier" } }] }),
    ).toEqual([]);
  });

  it("drops a duplicate volume id", () => {
    const twice = { items: [payload.items[0], payload.items[0]] };
    expect(mapGoogleBooksVolumes(twice)).toHaveLength(1);
  });

  it("answers an empty list for a malformed document", () => {
    expect(mapGoogleBooksVolumes(null)).toEqual([]);
    expect(mapGoogleBooksVolumes({})).toEqual([]);
    expect(mapGoogleBooksVolumes({ items: "not an array" })).toEqual([]);
  });
});

describe("YouTube mapping", () => {
  const search = {
    items: [
      {
        id: { kind: "youtube#channel", channelId: "UCabc123" },
        snippet: {
          channelTitle: "The Immigrant",
          title: "The Immigrant",
          thumbnails: {
            high: { url: "https://yt3.ggpht.com/channel.jpg" },
          },
        },
      },
      {
        // A video slipped into the result. It has no channelId, so it is dropped
        // rather than turned into a favourite for the wrong thing.
        id: { kind: "youtube#video", videoId: "xyz" },
        snippet: { title: "Some video" },
      },
    ],
  };

  it("keeps only channel results and uses the channel id", () => {
    const hits = mapYouTubeSearch(search);

    expect(hits).toEqual([
      {
        providerId: "UCabc123",
        title: "The Immigrant",
        imageUrl: "https://yt3.ggpht.com/channel.jpg",
        externalUrl: "https://www.youtube.com/channel/UCabc123",
      },
    ]);
  });

  it("folds the handle from channels.list into the entry", () => {
    const [channel] = mergeYouTubeChannels(mapYouTubeSearch(search), {
      items: [
        {
          id: "UCabc123",
          snippet: { customUrl: "@GhareebElshaikh" },
        },
      ],
    });

    expect(channel).toMatchObject({
      provider: "youtube",
      providerId: "UCabc123",
      kind: "channel",
      credit: "@GhareebElshaikh",
      year: null,
      endYear: null,
    });
  });

  it("adds the @ when the catalogue returns a bare handle", () => {
    const [channel] = mergeYouTubeChannels(mapYouTubeSearch(search), {
      items: [{ id: "UCabc123", snippet: { customUrl: "GhareebElshaikh" } }],
    });

    expect(channel.credit).toBe("@GhareebElshaikh");
  });

  it("keeps the channel when the handle lookup failed or had no handle", () => {
    for (const payload of [{}, null, { items: [] }]) {
      const [channel] = mergeYouTubeChannels(mapYouTubeSearch(search), payload);
      expect(channel.credit).toBeNull();
      expect(channel.title).toBe("The Immigrant");
    }
  });
});

describe("TMDB mapping", () => {
  const moviePayload = {
    results: [
      {
        id: 37799,
        title: "The Social Network",
        release_date: "2010-10-01",
        poster_path: "/poster.jpg",
      },
      { id: 37799, title: "The Social Network", release_date: "2010-10-01" },
      { title: "No id" },
    ],
  };

  it("maps a film with its poster and public page", () => {
    const [movie] = mapTmdbResults(moviePayload, "movie");

    expect(movie).toMatchObject({
      provider: "tmdb",
      providerId: "37799",
      kind: "movie",
      title: "The Social Network",
      credit: null,
      year: 2010,
      endYear: null,
      imageUrl: "https://image.tmdb.org/t/p/w342/poster.jpg",
      externalUrl: "https://www.themoviedb.org/movie/37799",
    });
  });

  it("drops a duplicate id and a result with none", () => {
    expect(mapTmdbResults(moviePayload, "movie")).toHaveLength(1);
  });

  it("maps a show from its name and first-air date, with no invented end year", () => {
    const [show] = mapTmdbResults(
      {
        results: [
          {
            id: 42009,
            name: "Mr. Robot",
            first_air_date: "2015-06-24",
            poster_path: null,
          },
        ],
      },
      "show",
    );

    expect(show).toMatchObject({
      kind: "show",
      title: "Mr. Robot",
      year: 2015,
      // The search response has no last-air date, so this is unknown, not running.
      endYear: null,
      imageUrl: null,
      externalUrl: "https://www.themoviedb.org/tv/42009",
    });
  });

  it("answers an empty list for a malformed document", () => {
    expect(mapTmdbResults({}, "movie")).toEqual([]);
    expect(mapTmdbResults(null, "show")).toEqual([]);
  });
});

describe("request limiter", () => {
  it("allows the limit and refuses the request after it", () => {
    const limiter = createRequestLimiter(3, 60_000);
    const now = 1_000_000;

    expect(limiter.allow("member-a", now)).toBe(true);
    expect(limiter.allow("member-a", now + 1)).toBe(true);
    expect(limiter.allow("member-a", now + 2)).toBe(true);
    expect(limiter.allow("member-a", now + 3)).toBe(false);
  });

  it("keeps a separate window per member", () => {
    const limiter = createRequestLimiter(1, 60_000);
    const now = 1_000_000;

    expect(limiter.allow("member-a", now)).toBe(true);
    expect(limiter.allow("member-a", now + 1)).toBe(false);
    expect(limiter.allow("member-b", now + 1)).toBe(true);
  });

  it("forgets requests that have left the window", () => {
    const limiter = createRequestLimiter(1, 1_000);

    expect(limiter.allow("member-a", 1_000)).toBe(true);
    expect(limiter.allow("member-a", 1_500)).toBe(false);
    expect(limiter.allow("member-a", 2_001)).toBe(true);
  });

  it("resets for a fresh process", () => {
    const limiter = createRequestLimiter(1, 60_000);

    expect(limiter.allow("member-a", 1_000)).toBe(true);
    limiter.reset();
    expect(limiter.allow("member-a", 1_001)).toBe(true);
  });
});
