"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, LocateFixed, MapPin } from "lucide-react";
import { selectIrlCityAction, rememberIrlCityAction } from "@/features/irl/actions";
import { irlCityHref } from "@/features/irl/filters";
import { IRL_CITIES } from "@/lib/constants";
import { PRODUCT_ERRORS } from "@/lib/notices";
import { cn } from "@/lib/utils";
import { TriblySpinner } from "@/components/ui/tribly-loader";

type LocationErrorCode =
  | "location-denied"
  | "location-unavailable"
  | "location-timeout"
  | "location-unsupported"
  | "location-outside";

function errorCodeForPosition(error: GeolocationPositionError | null): LocationErrorCode {
  switch (error?.code) {
    case 1:
      return "location-denied";
    case 2:
      return "location-unavailable";
    case 3:
      return "location-timeout";
    default:
      return "location-unavailable";
  }
}

/**
 * The city line above the grid.
 *
 * The city is a filter on this screen rather than a separate step: the member is
 * choosing what to do here, and the city is the answer to "where". It is drawn as
 * one compact chip with the place's name and a chevron. Tapping the chip opens
 * a dropdown with GPS detection and every supported city, so the member can
 * switch without leaving the hub.
 */
export function CityPill({ city, label }: { city: string; label: string }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedCity, setSelectedCity] = useState(city);
  const [pending, startTransition] = useTransition();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<LocationErrorCode | null>(null);
  const router = useRouter();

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
    setLocationError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.append("city", optionValue);
      await selectIrlCityAction(formData);
    });
  }

  function handleLocate() {
    if (locating || pending) return;

    setLocationError(null);

    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      typeof navigator === "undefined" ||
      !("geolocation" in navigator)
    ) {
      setLocationError("location-unsupported");
      return;
    }

    setLocating(true);
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          startTransition(async () => {
            try {
              const result = await rememberIrlCityAction(
                position.coords.latitude,
                position.coords.longitude,
              );

              if (result.status === "found") {
                setOpen(false);
                router.push(irlCityHref(result.city));
                return;
              }

              setLocationError(
                result.status === "outside" ? "location-outside" : "location-unavailable",
              );
            } catch {
              setLocationError("location-unavailable");
            } finally {
              setLocating(false);
            }
          });
        },
        (error) => {
          setLocating(false);
          setLocationError(errorCodeForPosition(error));
        },
        {
          enableHighAccuracy: false,
          timeout: 10_000,
          maximumAge: 5 * 60 * 1000,
        },
      );
    } catch {
      setLocating(false);
      setLocationError("location-unavailable");
    }
  }

  return (
    <div ref={containerRef} className="relative mx-auto inline-block">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        disabled={pending || locating}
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
        <div className="absolute left-1/2 top-full z-50 mt-2 w-64 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-1 shadow-lg">
          {/* GPS detection option */}
          <div className="border-b border-slate-100 p-1">
            <button
              type="button"
              onClick={handleLocate}
              disabled={locating || pending}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm text-slate-700 transition-colors hover:bg-brand-50 disabled:opacity-50"
            >
              {locating ? (
                <TriblySpinner size="xs" />
              ) : (
                <LocateFixed aria-hidden="true" className="size-4 text-brand-700" />
              )}
              <span className="flex-1 font-medium">
                {locating ? "Finding your location…" : "Use my current location"}
              </span>
            </button>
            {locationError ? (
              <p className="px-3 py-2 text-xs text-amber-700">
                {PRODUCT_ERRORS[locationError]?.message}
              </p>
            ) : null}
          </div>

          {/* Manual city list */}
          <ul role="listbox" aria-label="Choose a city" className="pt-1">
            {IRL_CITIES.map((option) => {
              const isActive = option.value === selectedCity;
              return (
                <li key={option.value} role="option" aria-selected={isActive}>
                  <button
                    type="button"
                    onClick={() => handleCitySelect(option.value)}
                    disabled={pending || locating}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm transition-colors disabled:opacity-50",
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
