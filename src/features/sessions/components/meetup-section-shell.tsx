"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Button, TOUCH_HEIGHT } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "tribly:meetups-hidden";

/**
 * The hidden flag is a tiny external store rather than a `useEffect` that calls
 * `setState`. That keeps the server snapshot (`false`, so the section is visible
 * before hydration) separate from the browser's stored choice, which is exactly
 * what `useSyncExternalStore` is for. Writes notify every subscriber, so the
 * button and the restored state cannot disagree.
 */
let cached: boolean | null = null;
const listeners = new Set<() => void>();

function readHidden(): boolean {
  if (cached !== null) return cached;
  try {
    cached = window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    cached = false;
  }
  return cached;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cached = event.newValue === "1";
    listener();
  };

  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function writeHidden(next: boolean): void {
  cached = next;
  try {
    if (next) window.localStorage.setItem(STORAGE_KEY, "1");
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode or a blocked storage API: the in-memory choice still holds.
  }
  for (const listener of listeners) listener();
}

/**
 * The Meetups section's chrome: title, real count, "See all" and "Hide".
 *
 * Hiding is a view preference, not a data change. It is stored in
 * `localStorage` under one key, so it survives a refresh and costs no request;
 * nothing about the meetup rows is touched. When hidden, a small "Show meetups"
 * control stays in place so the section is discoverable again rather than
 * silently lost.
 *
 * The stored value is read after mount, so the server and the first client
 * render agree (visible); the preference then applies on the next frame.
 */
export function MeetupSectionShell({
  count,
  children,
  collapsible = true,
}: {
  /** Real total of eligible meetups, or null when the read failed. */
  count: number | null;
  children: ReactNode;
  /** False for a failed read, which must stay visible even if meetups are hidden. */
  collapsible?: boolean;
}) {
  const hidden = useSyncExternalStore(subscribe, readHidden, () => false);

  if (hidden && collapsible) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-white/60 px-4 py-3">
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <EyeOff aria-hidden="true" className="size-4" />
          Meetups are hidden.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => writeHidden(false)}
          className={cn(TOUCH_HEIGHT, "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600")}
        >
          <Eye aria-hidden="true" className="size-4" />
          Show meetups
        </Button>
      </div>
    );
  }

  return (
    <section aria-labelledby="meetups-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2
          id="meetups-heading"
          className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900"
        >
          Meetups
          {count !== null && count > 0 ? (
            <span
              aria-label={`${count} ${count === 1 ? "meetup" : "meetups"}`}
              className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-brand-800 ring-1 ring-brand-200"
            >
              {count}
            </span>
          ) : null}
        </h2>

        <div className="ml-auto flex items-center gap-1">
          <Link
            href="/events?format=in_person"
            aria-label={
              count !== null && count > 0
                ? `See all ${count} upcoming ${count === 1 ? "meetup" : "meetups"}`
                : "See all upcoming meetups"
            }
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 text-xs font-semibold text-brand-800 hover:bg-brand-50 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
              TOUCH_HEIGHT,
            )}
          >
            See all
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
          {collapsible ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => writeHidden(true)}
              aria-label="Hide meetups"
              className={cn(
                "text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
                TOUCH_HEIGHT,
              )}
            >
              <EyeOff aria-hidden="true" className="size-4" />
              Hide
            </Button>
          ) : null}
        </div>
      </div>

      {children}
    </section>
  );
}
