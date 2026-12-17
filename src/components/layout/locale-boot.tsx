import { LOCALE_COOKIE } from "@/lib/i18n";

/**
 * Sets `<html lang dir>` from the locale cookie before first paint.
 *
 * The root layout is a Server Component that cannot await the member's profile
 * without making every page dynamic, so the server renders the English/LTR
 * defaults and this tiny inline script corrects the document element as soon as
 * the parser reaches it — before any content is painted. It reads only the
 * cookie (the same value `resolveLocale()` prefers after the profile), which is
 * why the language switcher writes the cookie even for signed-in members.
 *
 * A plain `<script>` rather than `next/script`: `next/script` strategies are
 * for analytics-style loading, and this has to run synchronously during parse.
 */
const BOOT = `(function(){try{var m=document.cookie.match(/(?:^|; )${LOCALE_COOKIE}=([^;]*)/);var l=m?decodeURIComponent(m[1]):"en";var d=l==="ar"?"rtl":"ltr";var e=document.documentElement;e.setAttribute("lang",l==="ar"?"ar":"en");e.setAttribute("dir",d);}catch(_){}})();`;

export function LocaleBoot() {
  return <script dangerouslySetInnerHTML={{ __html: BOOT }} />;
}
