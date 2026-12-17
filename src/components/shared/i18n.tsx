"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { DEFAULT_LOCALE, dirForLocale, type Locale } from "@/lib/i18n";
import { messages, type Messages } from "@/lib/i18n/messages";

/**
 * The interface language for client components.
 *
 * Server components do not need this: they resolve the locale themselves with
 * `resolveLocale()` and read `messages[locale]` directly. Client components
 * deep in a page get the same catalog through context, mounted once by the app
 * shell. Outside the shell (marketing and auth pages today) `useI18n()` falls
 * back to English, so a component can adopt the hook before its route does.
 */

type I18n = {
  locale: Locale;
  dir: "ltr" | "rtl";
  /** Dot-path lookup into the catalog, e.g. `t("nav.items.feed")`. */
  t: (path: string) => string;
  /** The whole catalog for the active locale (rarely needed; prefer `t`). */
  messages: Messages;
};

const I18nContext = createContext<I18n | null>(null);

function lookup(catalog: Messages, path: string): unknown {
  let node: unknown = catalog;
  for (const key of path.split(".")) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

function translate(locale: Locale, path: string): string {
  const localized = lookup(messages[locale], path);
  if (typeof localized === "string") return localized;
  const fallback = lookup(messages[DEFAULT_LOCALE], path);
  return typeof fallback === "string" ? fallback : path;
}

const FALLBACK: I18n = {
  locale: DEFAULT_LOCALE,
  dir: dirForLocale(DEFAULT_LOCALE),
  t: (path) => translate(DEFAULT_LOCALE, path),
  messages: messages[DEFAULT_LOCALE],
};

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value: I18n = {
    locale,
    dir: dirForLocale(locale),
    t: (path) => translate(locale, path),
    messages: messages[locale],
  };

  // The boot script only runs on a full document load. When the language
  // changes through the switcher the server re-renders with the new locale,
  // and this keeps <html lang dir> in step without a reload.
  useEffect(() => {
    document.documentElement.setAttribute("lang", locale);
    document.documentElement.setAttribute("dir", dirForLocale(locale));
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext) ?? FALLBACK;
}
