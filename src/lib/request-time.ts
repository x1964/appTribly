import "server-only";
import { cache } from "react";

/**
 * The instant this request's render began, in milliseconds.
 *
 * A server component cannot know the reader's clock, so anything that will keep
 * ticking in the browser needs the server's own instant as the value to render —
 * and to hydrate from — before the browser takes over. This is that instant.
 *
 * `cache` makes it one value per request rather than one per call, so every post
 * on a page is measured against the same "now" and two cards can never disagree
 * by a few milliseconds. It is deliberately *not* an interval or a global: a
 * cached request time is the only kind a server component can hold, since React
 * requires components to be idempotent for the same input.
 *
 * `server-only` because this is a fact about the server's clock. Importing it
 * from a client component is a mistake — the browser has its own clock — and the
 * import turns that into a build error rather than into a subtly wrong timestamp.
 */
export const requestTime = cache(() => Date.now());
