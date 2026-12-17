"use client";

import { useActionState } from "react";
import { useI18n } from "@/components/shared/i18n";
import { LOCALES, LOCALE_LABELS, type Locale } from "@/lib/i18n";
import { setLocaleAction } from "@/features/i18n/actions";
import { IDLE_ACTION_STATE } from "@/types/domain";
import { cn } from "@/lib/utils";

/**
 * The interface-language switcher.
 *
 * Two pills, one per locale, with the active one marked. Choosing a language
 * runs `setLocaleAction`, which writes the cookie (instant, works signed out)
 * and `profiles.locale` (durable, signed in); the layout re-render then flips
 * `I18nProvider` and `<html dir>` together — no reload needed.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, t } = useI18n();
  const [state, formAction, pending] = useActionState(setLocaleAction, IDLE_ACTION_STATE);

  function choose(next: Locale) {
    if (next === locale || pending) return;
    const data = new FormData();
    data.set("locale", next);
    formAction(data);
  }

  return (
    <div className={className}>
      <p className="px-1 pb-1.5 text-xs font-medium text-slate-500">{t("language.label")}</p>
      <div
        role="group"
        aria-label={t("language.label")}
        className="flex gap-1 rounded-xl bg-slate-100 p-1"
      >
        {LOCALES.map((option) => {
          const active = option === locale;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              disabled={pending}
              onClick={() => choose(option)}
              className={cn(
                "min-h-9 flex-1 rounded-lg px-3 text-sm font-medium transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
                active
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900",
                pending && "opacity-60",
              )}
            >
              {LOCALE_LABELS[option]}
            </button>
          );
        })}
      </div>
      {state.status === "error" ? (
        <p className="px-1 pt-1.5 text-xs text-red-600" role="alert">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
