/**
 * Interface language.
 *
 * Two locales ship: English (LTR) and Arabic (RTL). The locale is resolved in
 * this order — the member's saved `profiles.locale`, then the `tribly_locale`
 * cookie (which is also what the pre-paint boot script reads, so `<html dir>`
 * and the rendered language can never disagree for a signed-out visitor), then
 * English.
 *
 * The cookie name and the profile column are deliberately the same word:
 * `locale`. `LOCALE_COOKIE` is the only place the cookie's name is written.
 */

export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "tribly_locale";

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "ar";
}

export function dirForLocale(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

/** The name a language switcher shows for each locale, in that locale. */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  ar: "العربية",
};

/**
 * Navigation destination and group ids.
 *
 * They live here rather than in `components/layout/navigation.ts` so the
 * message catalogs can type-check their label maps against the real ids
 * without `lib/` importing from `components/`. `navigation.ts` re-exports them.
 */
export type NavItemId =
  | "feed"
  | "discover"
  | "leaf"
  | "friends"
  | "irl"
  | "events"
  | "messages"
  | "tribes"
  | "profile";

export type NavGroupId = "core" | "personal";
