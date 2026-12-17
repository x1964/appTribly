import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/update-session";
import { DEFAULT_AUTH_DESTINATION, isSafeInternalPath } from "@/lib/redirects";

/**
 * Next.js 16 request proxy (the successor of `middleware.ts`).
 *
 * Two jobs, in this order:
 *   1. Refresh the Supabase session cookies so an active member is not logged
 *      out when their access token expires mid-browsing.
 *   2. Do *optimistic* routing: bounce unsigned visitors away from the product
 *      and signed-in members away from the auth pages.
 *
 * It is deliberately NOT the authorization boundary. Claims are only used to
 * decide where to send someone; the actual decision is re-made from the
 * verified session on every protected page, in every Server Action and in
 * every RLS policy (docs/SECURITY.md).
 */

const PUBLIC_AUTH_PATHS = new Set([
  "/login",
  "/sign-up",
  "/forgot-password",
  "/reset-password",
]);

/**
 * Public marketing pages that are a single path segment.
 *
 * `isProductPath()` treats every other one-segment address as a member profile,
 * so without this list the footer's Privacy, Terms and Contact links would send
 * an unsigned visitor to the sign-in page instead of the page they asked for.
 */
const PUBLIC_MARKETING_PATHS = new Set([
  "/privacy",
  "/terms",
  "/contact",
  // Public meetup pages (`/meetups/[slug]` is already public by its two
  // segments; the index needs the explicit entry because a bare single
  // segment would otherwise be read as a member profile).
  "/meetups",
]);

const PRODUCT_PREFIXES = [
  "/account",
  "/feed",
  "/discover",
  "/tribes",
  "/events",
  "/sessions",
  "/irl",
  "/members",
  "/connections",
  "/friends",
  "/settings",
  "/feedback",
  "/admin",
  "/onboarding",
];

function isProductPath(pathname: string): boolean {
  const normalized =
    pathname !== "/" && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;

  if (PUBLIC_AUTH_PATHS.has(normalized)) return false;
  if (PUBLIC_MARKETING_PATHS.has(normalized)) return false;

  const listed = PRODUCT_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
  if (listed) return true;

  // A member's profile lives at the top level (`/<username>`), so every other
  // single-segment address is a product page too. The matcher already excludes
  // static files, and the landing page is the empty path.
  return normalized !== "/" && /^\/[^/]+$/.test(normalized);
}

/** Only same-origin, absolute paths are accepted as post-login destinations. */
function safeNextPath(request: NextRequest): string | null {
  const next = request.nextUrl.searchParams.get("next");
  if (!isSafeInternalPath(next)) return null;
  return next;
}

export async function proxy(request: NextRequest) {
  const { response, claims } = await updateSession(request);
  const { pathname } = request.nextUrl;

  // The /zwa subtree is a self-contained Arabic app with its own Supabase
  // project and its own client-side auth prompts. Tribly's session claims and
  // product-path redirects must not touch it — a bare /zwa would otherwise be
  // read as a member profile and bounced to /login.
  if (pathname === "/zwa" || pathname.startsWith("/zwa/")) {
    return response;
  }

  // Connections used to live at `/friends`. Keep shared and bookmarked legacy
  // URLs working, but make `/connections` the single public destination.
  if (pathname === "/friends" || pathname.startsWith("/friends/")) {
    const destination = new URL(request.url);
    destination.pathname = pathname.replace(/^\/friends/, "/connections");
    const redirect = NextResponse.redirect(destination);
    copyCookies(response, redirect);
    return redirect;
  }

  if (claims) {
    // The public landing page is for visitors without a session. A member who
    // opens the site root is already home, so send them to the feed rather than
    // making them dismiss a sign-up page they have already completed.
    if (pathname === "/") {
      const redirect = NextResponse.redirect(
        new URL(DEFAULT_AUTH_DESTINATION, request.url),
      );
      copyCookies(response, redirect);
      return redirect;
    }

    if (PUBLIC_AUTH_PATHS.has(pathname)) {
      const destination = safeNextPath(request) ?? DEFAULT_AUTH_DESTINATION;
      const redirect = NextResponse.redirect(new URL(destination, request.url));
      copyCookies(response, redirect);
      return redirect;
    }
    return response;
  }

  if (isProductPath(pathname)) {
    const loginUrl = new URL("/login", request.url);
    const target = `${pathname}${request.nextUrl.search}`;
    if (target !== DEFAULT_AUTH_DESTINATION) loginUrl.searchParams.set("next", target);
    const redirect = NextResponse.redirect(loginUrl);
    copyCookies(response, redirect);
    return redirect;
  }

  return response;
}

/** Keeps refreshed session cookies when we answer with a redirect instead. */
function copyCookies(from: NextResponse, to: NextResponse) {
  for (const cookie of from.cookies.getAll()) {
    to.cookies.set(cookie);
  }
}

export const config = {
  matcher: [
    /*
     * Everything except Next.js internals, the image optimizer and static
     * metadata/asset files.
     *
     * `webmanifest` and `html` matter beyond speed: `isProductPath()` treats
     * every single-segment address as a member profile, so an unsigned
     * browser asking for `/manifest.webmanifest` (or a static HTML file such as
     * the Google site-verification page) would have been answered with a login
     * redirect instead of the file.
     */
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?|webmanifest|html)$).*)",
  ],
};
