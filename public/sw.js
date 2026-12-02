/*
 * Tribly's service worker.
 *
 * Its whole job is to make the installed app feel installed: repeat visits
 * paint from cache instead of the network, and a dead connection gets a real
 * page instead of the browser's error screen. Three rules keep it safe on an
 * application where pages carry member-private data:
 *
 *  1. **Only immutable build output is cached.** `/_next/static/` files are
 *     content-hashed — a new deploy ships new URLs, so a cached file can never
 *     be stale — and the brand images under `/icons/` and `/img/` only change
 *     when we ship them. Everything else, including every HTML page, misses
 *     the cache entirely.
 *  2. **Navigations are network-first and never stored.** A feed page can hold
 *     posts the member is allowed to see and nobody else; writing that to a
 *     cache would leak it to the next person holding the device. When the
 *     network fails, the precached offline document answers instead.
 *  3. **Member data never touches the cache.** RSC payloads, `/api/` calls and
 *     every other fetch pass straight through to the network.
 *
 * `cacheComponents`/partial prerendering means a page's static shell and its
 * streamed member data arrive in the same document, which is exactly why rule
 * 2 exists: there is no "safe half" of an HTML response to keep.
 */

const VERSION = "v2";
const STATIC_CACHE = `tribly-static-${VERSION}`;
/*
 * A self-contained document, not a Next.js route: it needs no client chunks,
 * so it still renders when the very thing that failed was a chunk load.
 */
const OFFLINE_URL = "/offline.html";

/*
 * What install guarantees: the offline document itself, plus the brand icons
 * the launch screen and the offline page paint with. Everything else is cached
 * on first use.
 */
const PRECACHE = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      // Take over immediately: the caches are namespaced by version, so an old
      // worker holding the page is the only thing an update could break.
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("tribly-") && key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** Immutable-by-convention paths: hashed build output and shipped brand art. */
function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/img/") ||
    pathname === "/logo.png" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.png" ||
    pathname === "/apple-icon.png"
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /*
   * A document load. Try the network; on failure answer with the offline
   * page. The navigation response itself is deliberately not cached — see
   * rule 2 above.
   */
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const offline = await caches.match(OFFLINE_URL);
        return offline ?? Response.error();
      }),
    );
    return;
  }

  /*
   * Immutable assets: cache first, fill on miss. `/_next/static/` URLs are
   * content-hashed so a hit can never serve last deploy's code.
   */
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  /*
   * Everything else — RSC payloads, `/api/`, uploads — goes to the network
   * untouched. Not calling `respondWith` at all is the honest version of
   * "no caching here".
   */
});
