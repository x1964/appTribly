"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { INTEREST_GROUPS, INTEREST_OPTIONS, interestOptionsByGroup } from "@/lib/constants";
import { interestEmoji, interestLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

/** The values the picker can offer. Legacy values are not in here. */
const SELECTABLE: ReadonlySet<string> = new Set(
  INTEREST_OPTIONS.map((option) => option.value),
);

/**
 * The one browsable interest catalogue.
 *
 * Every surface that lets a member choose interests renders this: the compact
 * editor's dialog on /settings/profile and /account/edit, the interest step of
 * onboarding, and the interests step of the assessment. It lives in
 * `components/shared/` because those are separate features; the catalogue itself
 * is `INTEREST_OPTIONS` — the same shared constant discovery filters by and the
 * database constraint mirrors — so this component never introduces a second idea
 * of what an interest is.
 *
 * It is *controlled*: the parent owns the selection (`selected`, `onToggle`,
 * `onRemove`) and this only draws it. That is what lets the surrounding form
 * decide when to persist — Apply in the dialog, Save on the onboarding step —
 * while the searching and category browsing stay local to the component.
 *
 * Every chip stays mounted whatever the search box holds; a query only *hides*
 * unselected chips (`hidden`, not an unmounted branch), which keeps a controlled
 * checkbox in the DOM and, more importantly, keeps the member's own selections on
 * screen while they search. A selected chip is never hidden.
 */
const STRINGS = {
  en: {
    countLine: (min: number, selected: number) =>
      `Select at least ${min} interests · ${selected} selected`,
    searchPlaceholder: "Search all interests…",
    searchLabel: "Search interests",
    yourPicks: "Your picks",
    removeLabel: (label: string) => `Remove ${label}`,
    all: "All",
    noMatch: (query: string) =>
      `No interests match “${query}”. Clear the search to see them all.`,
    atMax: "That is the most one profile can hold. Remove one to add another.",
  },
  ar: {
    countLine: (min: number, selected: number) =>
      `اختار على الأقل ${min} اهتمامات · ${selected} مختارة`,
    searchPlaceholder: "دوّر على أي اهتمام…",
    searchLabel: "دوّر في الاهتمامات",
    yourPicks: "اختياراتك",
    removeLabel: (label: string) => `شيل ${label}`,
    all: "الكل",
    noMatch: (query: string) => `مفيش اهتمامات مطابقة لـ “${query}”. امسح البحث عشان تشوف الكل.`,
    atMax: "ده أقصى عدد ممكن. شيل واحد عشان تضيف تاني.",
  },
} as const;

export function InterestCatalog({
  selected,
  onToggle,
  onRemove,
  max,
  min,
  locale = "en",
}: {
  selected: string[];
  onToggle: (value: string) => void;
  /** Removes a value outright, used by the selected row. */
  onRemove: (value: string) => void;
  /** The caller owns the rule: onboarding, the profile editor and the assessment differ. */
  max: number;
  min: number;
  /** Chrome language only — interest names themselves stay as catalogued. */
  locale?: "en" | "ar";
}) {
  const strings = STRINGS[locale];
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string>("all");

  const term = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!term) return null;
    return new Set(
      INTEREST_OPTIONS.filter((option) => option.label.toLowerCase().includes(term)).map(
        (option) => option.value,
      ),
    );
  }, [term]);

  // A search always looks at the whole catalogue, never only the visible
  // category, so a member can find a chip without first guessing its group.
  const activeGroup = term ? "all" : group;
  const groups = interestOptionsByGroup().filter(
    (entry) => activeGroup === "all" || entry.value === activeGroup,
  );

  const atMaximum = selected.length >= max;
  const visibleCount = matches
    ? INTEREST_OPTIONS.filter((option) => matches.has(option.value)).length
    : groups.reduce((total, entry) => total + entry.options.length, 0);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-slate-500" aria-live="polite">
        {strings.countLine(min, selected.length)}
      </p>

      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          placeholder={strings.searchPlaceholder}
          aria-label={strings.searchLabel}
          className="min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pe-3 ps-9 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 sm:text-sm"
        />
      </div>

      {selected.length > 0 ? (
        <div className="flex flex-col gap-1.5 rounded-lg bg-brand-50 p-2.5 ring-1 ring-brand-100">
          <p className="text-[11px] font-semibold tracking-wide text-brand-800 uppercase">
            {strings.yourPicks}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {selected.map((value) => (
              <li key={value}>
                <span className="inline-flex items-center gap-1 rounded-full bg-white py-1 ps-2.5 pe-1 text-xs font-medium text-brand-900 ring-1 ring-brand-200">
                  {/*
                    A value saved from an earlier catalogue has no checkbox of its
                    own (the picker does not offer it any more), so it is carried
                    through the submission here. Without this, removing a different
                    chip would silently drop it from the profile.
                  */}
                  {SELECTABLE.has(value) ? null : (
                    <input type="hidden" name="interests" value={value} />
                  )}
                  <span aria-hidden="true">{interestEmoji(value)}</span>
                  {interestLabel(value)}
                  <button
                    type="button"
                    onClick={() => onRemove(value)}
                    aria-label={strings.removeLabel(interestLabel(value))}
                    className="inline-flex size-4 items-center justify-center rounded-full text-brand-700 transition-colors hover:bg-brand-100"
                  >
                    <X aria-hidden="true" className="size-3" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Category navigation. Selecting one clears the search, so a category tap
          is never silently ignored because a query is still filtering the list. */}
      <div className="-mx-1 flex flex-wrap gap-1.5 px-1">
        <CategoryPill
          active={activeGroup === "all"}
          onClick={() => {
            setQuery("");
            setGroup("all");
          }}
        >
          {strings.all}
        </CategoryPill>
        {INTEREST_GROUPS.map((entry) => (
          <CategoryPill
            key={entry.value}
            active={activeGroup === entry.value}
            onClick={() => {
              setQuery("");
              setGroup(entry.value);
            }}
          >
            {entry.label}
          </CategoryPill>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        {groups.map((entry) => {
          const groupHasVisible = entry.options.some(
            (option) =>
              selected.includes(option.value) || !matches || matches.has(option.value),
          );

          return (
            <div
              key={entry.value}
              className={cn("flex flex-col gap-2", !groupHasVisible && "hidden")}
            >
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {entry.label}
              </p>
              <div className="flex flex-wrap gap-2">
                {entry.options.map((option) => {
                  const active = selected.includes(option.value);
                  const hidden = !active && matches ? !matches.has(option.value) : false;
                  const blocked = !active && atMaximum;

                  return (
                    <label
                      key={option.value}
                      className={cn(
                        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                        active
                          ? "border-brand-700 bg-brand-500 text-brand-950"
                          : "border-slate-300 bg-white text-slate-700 hover:border-slate-400",
                        blocked && "cursor-not-allowed opacity-40",
                        hidden && "hidden",
                      )}
                    >
                      <input
                        type="checkbox"
                        name="interests"
                        value={option.value}
                        checked={active}
                        disabled={blocked}
                        onChange={() => onToggle(option.value)}
                        className="sr-only"
                      />
                      <span aria-hidden="true">{option.emoji}</span>
                      {option.label}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {matches && visibleCount === 0 ? (
        <p className="text-xs text-slate-500">
          {strings.noMatch(query.trim())}
        </p>
      ) : null}

      {atMaximum ? (
        <p className="text-xs text-slate-500">
          {strings.atMax}
        </p>
      ) : null}
    </div>
  );
}

function CategoryPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors",
        active
          ? "border-brand-700 bg-brand-500 text-brand-950"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900",
      )}
    >
      {children}
    </button>
  );
}
