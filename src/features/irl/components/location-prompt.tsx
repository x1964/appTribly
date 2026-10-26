"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LocateFixed, MapPin } from "lucide-react";
import {
  dismissIrlLocationPromptAction,
  rememberIrlCityAction,
} from "@/features/irl/actions";
import { irlCityHref, irlCityStepHref } from "@/features/irl/filters";
import { buttonClasses, Button } from "@/components/ui/button";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { DIALOG_PANEL, DIALOG_SHEET, DialogCloseButton } from "@/components/ui/dialog";
import { PRODUCT_ERRORS } from "@/lib/notices";
import { cn } from "@/lib/utils";

/**
 * The user-initiated location experience.
 *
 * The browser's position is requested only after a real tap on "Use my current
 * location" — never on mount, never from a link, and never in the background.
 * The coordinates travel to one Server Action, which resolves the nearest
 * supported city and remembers only the city. Nothing precise is stored.
 *
 * Every failure the Geolocation API can report is turned into product wording
 * from `PRODUCT_ERRORS`: denied permission, unavailable position, timeout, a
 * browser without the API, and a position outside every supported city. In each
 * case the manual city list remains the way forward.
 */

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

function useIrlLocation() {
  const router = useRouter();
  const [errorCode, setErrorCode] = useState<LocationErrorCode | null>(null);
  const [asking, setAsking] = useState(false);
  const [redirecting, startTransition] = useTransition();

  function locate() {
    // A second tap while the browser is already asking must not open a second
    // permission prompt or a second request.
    if (asking || redirecting) return;

    setErrorCode(null);

    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      typeof navigator === "undefined" ||
      !("geolocation" in navigator)
    ) {
      setErrorCode("location-unsupported");
      return;
    }

    setAsking(true);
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
                router.push(irlCityHref(result.city));
                return;
              }

              setErrorCode(
                result.status === "outside" ? "location-outside" : "location-unavailable",
              );
            } catch {
              setErrorCode("location-unavailable");
            } finally {
              setAsking(false);
            }
          });
        },
        (error) => {
          setAsking(false);
          setErrorCode(errorCodeForPosition(error));
        },
        {
          // A city is a coarse answer, so high accuracy would only make the prompt
          // slower and more invasive. Five minutes of caching is enough to make a
          // retry instant without remembering anything on the server.
          enableHighAccuracy: false,
          timeout: 10_000,
          maximumAge: 5 * 60 * 1000,
        },
      );
    } catch {
      // Some embedded browsers expose the API but refuse the call outright.
      setAsking(false);
      setErrorCode("location-unavailable");
    }
  }

  return { locate, pending: asking || redirecting, errorCode };
}

function LocationError({ code }: { code: LocationErrorCode }) {
  return (
    <p
      role="alert"
      className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-950 ring-1 ring-amber-200"
    >
      {PRODUCT_ERRORS[code]?.message}
    </p>
  );
}

/**
 * The first-visit prompt.
 *
 * Native `<dialog>` for focus trapping, Escape handling and the top layer. The
 * server decides whether it should open (no city chosen, no line, no profile
 * area and no earlier dismissal), so the component never guesses from storage it
 * cannot read. Closing it — by the close button, Escape, the backdrop or "Not
 * now" — remembers the dismissal.
 */
export function IrlLocationPrompt({
  openOnMount,
  cityLabel,
}: {
  openOnMount: boolean;
  /** The city the hub is showing while no choice has been made, or null. */
  cityLabel: string | null;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const openedRef = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  const { locate, pending, errorCode } = useIrlLocation();

  useEffect(() => {
    if (!openOnMount || openedRef.current) return;
    openedRef.current = true;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      primaryRef.current?.focus();
    }
  }, [openOnMount]);

  function close() {
    dialogRef.current?.close();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClose={() => {
        // Every way out of the prompt is "not now": remember it so the question
        // is not asked again on the next visit.
        void dismissIrlLocationPromptAction();
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === event.currentTarget) close();
      }}
      className={cn(
        DIALOG_PANEL,
        DIALOG_SHEET,
        "w-[min(24rem,calc(100vw-2rem))] p-5 sm:p-6",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800"
        >
          <MapPin className="size-5" />
        </span>
        <DialogCloseButton onClick={close} label="Close the location prompt" />
      </div>

      <h2 id={titleId} className="mt-4 text-xl font-black tracking-tight text-slate-950">
        Find meetups near you
      </h2>
      <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-slate-600">
        Share your current location once and we will open the closest supported city. Tribly uses the
        coordinates only to pick that city and does not store them.
      </p>

      <p className="mt-3 text-xs text-slate-500">
        {cityLabel ? (
          <>
            Showing <span className="font-semibold text-slate-700">{cityLabel}</span> for now.
          </>
        ) : (
          "No city chosen yet."
        )}
      </p>

      <div className="mt-5 flex flex-col gap-2">
        <button
          ref={primaryRef}
          type="button"
          onClick={locate}
          disabled={pending}
          aria-busy={pending}
          className={buttonClasses("primary", "md", "h-11 w-full rounded-full")}
        >
          {pending ? (
            <TriblySpinner size="sm" />
          ) : (
            <LocateFixed aria-hidden="true" className="size-4" />
          )}
          {pending ? "Finding your location…" : "Use my current location"}
        </button>

        <Link
          href={irlCityStepHref()}
          className="inline-flex h-11 w-full items-center justify-center rounded-full bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Choose a city manually
        </Link>

        <button
          type="button"
          onClick={close}
          className="inline-flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Not now
        </button>
      </div>

      <div aria-live="polite" className="mt-3">
        {errorCode ? <LocationError code={errorCode} /> : null}
      </div>
    </dialog>
  );
}

/**
 * The same control on the city screen, without the first-visit dialog.
 *
 * A member who dismissed the prompt — or who opened the city list deliberately —
 * should still be able to ask the browser for a position. The manual list stays
 * directly below this button, so a refusal is never a dead end.
 */
export function UseMyLocationButton() {
  const { locate, pending, errorCode } = useIrlLocation();

  return (
    <div className="rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_30px_-26px_rgba(15,23,42,0.45)] ring-1 ring-slate-900/5">
      <Button
        type="button"
        variant="outline"
        onClick={locate}
        disabled={pending}
        aria-busy={pending}
        className="h-11 w-full rounded-full"
      >
        {pending ? (
          <TriblySpinner size="sm" />
        ) : (
          <LocateFixed aria-hidden="true" className="size-4" />
        )}
        {pending ? "Finding your location…" : "Use my current location"}
      </Button>
      <p className="mt-2 text-center text-xs leading-relaxed text-slate-500">
        We use it once to choose the nearest supported city. Coordinates are not stored.
      </p>
      <div aria-live="polite">
        {errorCode ? (
          <div className="mt-2">
            <LocationError code={errorCode} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The inline chooser the hub keeps on the page while no city is known.
 *
 * It is the same explicit request as the dialog and the city screen — the
 * browser is asked only after the button is pressed — but it lives in the flow
 * of the page so a member who dismissed the first-visit prompt still has a way
 * to answer. The manual list is directly below it, and neither path records a
 * precise position: only the resolved city is remembered.
 */
export function IrlLocationChooser() {
  const { locate, pending, errorCode } = useIrlLocation();

  return (
    <div className="rounded-[1.5rem] border border-brand-500/15 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_30px_-24px_rgba(15,23,42,0.4)]">
      <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-slate-900">
        <MapPin aria-hidden="true" className="size-4 text-brand-800" />
        Where are you meeting?
      </p>
      <p className="mt-1 text-center text-xs leading-relaxed text-slate-500">
        Choose a city to see who is waiting and what is already planned.
      </p>

      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={locate}
          disabled={pending}
          aria-busy={pending}
          className={buttonClasses("primary", "md", "h-11 w-full rounded-full")}
        >
          {pending ? (
            <TriblySpinner size="sm" />
          ) : (
            <LocateFixed aria-hidden="true" className="size-4" />
          )}
          {pending ? "Finding your location…" : "Use my current location"}
        </button>

        <Link
          href={irlCityStepHref()}
          className="inline-flex h-11 w-full items-center justify-center rounded-full bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Choose a city manually
        </Link>
      </div>

      <div aria-live="polite">
        {errorCode ? (
          <div className="mt-2">
            <LocationError code={errorCode} />
          </div>
        ) : null}
      </div>

      <p className="mt-2 text-center text-[11px] leading-relaxed text-slate-400">
        You can keep browsing without a city. Coordinates are not stored.
      </p>
    </div>
  );
}
