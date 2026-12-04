"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ChevronDown, MapPin } from "lucide-react";
import { selectIrlCityAction } from "@/features/irl/actions";
import { IRL_CITIES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The city line above the grid.
 *
 * The city is a filter on this screen rather than a separate step: the member is
 * choosing what to do here, and the city is the answer to "where". It is drawn as
 * one compact chip with the place's name and a chevron. Tapping the chip opens
 * a dropdown with every supported city, so the member can switch without leaving
 * the hub.
 */
export function CityPill({ city, label }: { city: string; label: string }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedCity, setSelectedCity] = useState(city);
  const [pending, startTransition] = useTransition();

  // Close on Escape and outside click
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  function handleCitySelect(optionValue: string) {
    setSelectedCity(optionValue);
    setOpen(false);
    startTransition(async () => {
      const formData = new FormData();
      formData.append("city", optionValue);
      await selectIrlCityAction(formData);
    });
  }

  return (
    <div ref={containerRef} className="relative mx-auto inline-block">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        disabled={pending}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Change city. Currently ${label}.`}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/5 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-colors hover:bg-white hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-50"
      >
        <MapPin aria-hidden="true" className="size-3.5 text-brand-700" />
        {label}
        <ChevronDown
          aria-hidden="true"
          className={cn("size-3.5 text-slate-400 transition-transform", open && "rotate-180")}
        />
      </button>

      {open ? (
        <div className="absolute left-1/2 top-full z-50 mt-2 w-56 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-1 shadow-lg">
          <ul role="listbox" aria-label="Choose a city">
            {IRL_CITIES.map((option) => {
              const isActive = option.value === selectedCity;
              return (
                <li key={option.value} role="option" aria-selected={isActive}>
                  <button
                    type="button"
                    onClick={() => handleCitySelect(option.value)}
                    disabled={pending}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors disabled:opacity-50",
                      isActive
                        ? "bg-brand-50 font-semibold text-brand-900"
                        : "text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    <MapPin
                      aria-hidden="true"
                      className={cn(
                        "size-4",
                        isActive ? "text-brand-700" : "text-slate-400",
                      )}
                    />
                    <span className="flex-1">{option.label}</span>
                    {isActive ? (
                      <Check aria-hidden="true" className="size-4 text-brand-700" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
