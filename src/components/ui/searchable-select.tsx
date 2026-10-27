"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent, ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Field, controlClass, fieldAria } from "@/components/ui/form";
import { cn } from "@/lib/utils";

/**
 * A searchable single-select that submits like a native `<select>`.
 *
 * Country lists are long enough that scrolling a native select is the slowest
 * part of editing a profile, so this control gives the field a text box and a
 * listbox while keeping the form contract simple: a hidden input named `name`
 * carries the selected value, exactly as a `<select>` would. Typing filters by
 * the visible label (and by the stored code); a code is only committed by
 * choosing an option, never by free text, so a typo cannot become a country.
 *
 * Two behaviours are deliberate, because both prevent real data loss:
 *
 *   * Editing the text does **not** tell the parent the value changed. The
 *     paired city must only be cleared when a different country is actually
 *     chosen, not while the member is still typing a search.
 *   * Text that never resolves to an option makes the control invalid, even
 *     when the field is optional. Removing a country means an empty field, not
 *     an unrecognised sentence, and a submission must not quietly turn it into
 *     "no country".
 *
 * It is a listbox, not a menu: the input owns focus throughout, options are
 * virtual targets, and the arrow keys move the active option. That keeps the
 * control usable with a keyboard and a screen reader without a dependency.
 */
export type SearchableOption = {
  value: string;
  label: string;
};

function normalise(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function SearchableSelect({
  id,
  name,
  label,
  options,
  defaultValue = "",
  placeholder,
  hint,
  error,
  required = false,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  options: ReadonlyArray<SearchableOption>;
  defaultValue?: string;
  placeholder?: string;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  onChange?: (value: string) => void;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const initial = options.find((option) => option.value === defaultValue);
  const [value, setValue] = useState(initial?.value ?? "");
  const [query, setQuery] = useState(initial?.label ?? "");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [invalid, setInvalid] = useState(false);

  const unmatched = query.trim().length > 0 && value === "";
  const shownError = error ?? (invalid ? `Choose a ${label.toLowerCase()} from the list.` : undefined);

  const filtered = useMemo(() => {
    const term = normalise(query);
    if (!term) return options;
    return options.filter(
      (option) =>
        normalise(option.label).includes(term) || normalise(option.value).includes(term),
    );
  }, [options, query]);

  // A native form must not accept text that was never resolved to an option.
  // This covers both the required editor and the optional onboarding field:
  // "optional" means the member may leave it empty, not that any sentence is a
  // valid country. An empty field stays valid.
  useEffect(() => {
    inputRef.current?.setCustomValidity(
      unmatched ? `Choose a ${label.toLowerCase()} from the list.` : "",
    );
  }, [unmatched, label]);

  // The list can be 250 rows long; keep the keyboard's active option visible.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    document.getElementById(`${listId}-option-${activeIndex}`)?.scrollIntoView({
      block: "nearest",
    });
  }, [activeIndex, listId, open]);

  function commit(option: SearchableOption) {
    setValue(option.value);
    setQuery(option.label);
    setOpen(false);
    setActiveIndex(-1);
    setInvalid(false);
    onChange?.(option.value);
    inputRef.current?.focus();
  }

  function handleInput(next: string) {
    setQuery(next);
    setOpen(true);
    setActiveIndex(-1);
    setInvalid(false);

    // Editing the text invalidates a previously chosen value until it is
    // confirmed again, but the parent is deliberately not told: a search in
    // progress is not a country change, and must not clear the city beside it.
    if (value) {
      const selected = options.find((option) => option.value === value);
      if (!selected || normalise(selected.label) !== normalise(next)) {
        setValue("");
      }
    }

    // An emptied field is an explicit removal, and the paired city should be
    // handled exactly as a country change would handle it. A partial search is
    // not: the parent is not told until an option is actually chosen.
    if (next.trim() === "") onChange?.("");
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setOpen(false);

    if (value) return;

    // A typed label that exactly matches an option is a real choice, even if
    // the member never pressed Enter. Anything else stays visible and invalid,
    // so the member can see what was not accepted instead of losing it.
    const exact = options.find((option) => normalise(option.label) === normalise(query));
    if (exact) {
      setValue(exact.value);
      setQuery(exact.label);
      setInvalid(false);
      onChange?.(exact.value);
      return;
    }

    setInvalid(query.trim().length > 0);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) =>
        filtered.length === 0 ? -1 : Math.min(current + 1, filtered.length - 1),
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => (current <= 0 ? 0 : current - 1));
      return;
    }

    if (event.key === "Enter") {
      if (open && activeIndex >= 0) {
        const option = filtered[activeIndex];
        if (option) {
          event.preventDefault();
          commit(option);
        }
        return;
      }

      // Enter on an exact name is a choice; Enter on anything else must not
      // submit the surrounding form with a value the member never selected.
      const exact = options.find((option) => normalise(option.label) === normalise(query));
      if (exact && !value) {
        event.preventDefault();
        commit(exact);
        return;
      }

      if (unmatched) {
        event.preventDefault();
        setInvalid(true);
        setOpen(true);
      }
      return;
    }

    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === "Tab") setOpen(false);
  }

  const activeOption = open && activeIndex >= 0 ? filtered[activeIndex] : undefined;
  const activeId = activeOption ? `${listId}-option-${activeIndex}` : undefined;

  return (
    <Field htmlFor={id} label={label} hint={hint} error={shownError} required={required}>
      <div className="relative" onBlur={handleBlur}>
        <input type="hidden" name={name} value={value} />

        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-haspopup="listbox"
          aria-activedescendant={activeId}
          aria-required={required || undefined}
          autoComplete="off"
          spellCheck={false}
          required={required}
          placeholder={placeholder}
          value={query}
          onChange={(event) => handleInput(event.currentTarget.value)}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className={cn(controlClass, "pr-10")}
          {...fieldAria(id, { hint, error: shownError })}
        />

        <button
          type="button"
          tabIndex={-1}
          aria-label={open ? `Hide ${label.toLowerCase()} options` : `Show ${label.toLowerCase()} options`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            // Toggling the list is not a removal. Clearing the search text here
            // would tell the parent the country changed and wipe the paired
            // city, which the member never asked for.
            setOpen((current) => !current);
            inputRef.current?.focus();
          }}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 hover:text-slate-800"
        >
          <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", open && "rotate-180")} />
        </button>

        {open ? (
          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-500">
                No {label.toLowerCase()} matches “{query}”.
              </li>
            ) : (
              filtered.map((option, index) => {
                const selected = option.value === value;
                return (
                  <li
                    key={option.value}
                    id={`${listId}-option-${index}`}
                    role="option"
                    aria-selected={selected}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm",
                      index === activeIndex ? "bg-brand-50 text-brand-900" : "text-slate-700",
                      selected && "font-medium",
                    )}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => commit(option)}
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {selected ? (
                      <Check aria-hidden="true" className="size-4 shrink-0 text-brand-700" />
                    ) : null}
                  </li>
                );
              })
            )}
          </ul>
        ) : null}
      </div>
    </Field>
  );
}
