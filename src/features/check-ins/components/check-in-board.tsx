"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CheckInPersonColumn } from "@/features/check-ins/components/check-in-person-column";
import { checkInRailStatus } from "@/features/check-ins/rules";
import type { CheckInBoardPerson } from "@/features/check-ins/types";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

/**
 * The Check-ins board: a rail of people and a snap-scrolling row of columns.
 *
 * The people are data, not markup — self first, then friends — so the count
 * is whatever the member actually has. Prev/next buttons, arrow keys and the
 * "n / N" indicator all drive the same scroll position; the rail above is a
 * second, faster way to jump to a person.
 */
export function CheckInBoard({
  people,
  composeHref,
  focusPersonId,
}: {
  people: CheckInBoardPerson[];
  /** Query string the self column's actions append to (e.g. "?compose=1"). */
  composeHref: string;
  /** Person to scroll to on first paint (from the Favorites view). */
  focusPersonId?: string | null;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const columnRefs = useRef<Array<HTMLElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(() => {
    if (!focusPersonId) return 0;
    const index = people.findIndex((person) => person.id === focusPersonId);
    return index >= 0 ? index : 0;
  });

  const scrollToIndex = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(index, people.length - 1));
    columnRefs.current[clamped]?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [people.length]);

  // Deep link from Favorites (?person=<id>): land on that column once. The
  // index itself was seeded into state above; this only moves the DOM.
  useEffect(() => {
    if (!focusPersonId) return;
    const index = people.findIndex((person) => person.id === focusPersonId);
    if (index >= 0) {
      // Instant, not smooth: this is the first paint, not a user gesture.
      columnRefs.current[index]?.scrollIntoView({ block: "nearest", inline: "center" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleScroll() {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const columns = columnRefs.current.filter(Boolean) as HTMLElement[];
    if (columns.length === 0) return;
    const center = scroller.scrollLeft + scroller.clientWidth / 2;
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    columns.forEach((column, index) => {
      const columnCenter = column.offsetLeft + column.offsetWidth / 2;
      const distance = Math.abs(columnCenter - center);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    setActiveIndex(best);
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      scrollToIndex(activeIndex + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      scrollToIndex(activeIndex - 1);
    }
  }

  if (people.length === 0) return null;

  const atStart = activeIndex <= 0;
  const atEnd = activeIndex >= people.length - 1;

  return (
    <div className="flex flex-col gap-4">
      {/* People rail — the fast way to jump; the board below is the detail. */}
      <nav aria-label="People on the board" className="overflow-x-auto pb-1">
        <ul className="flex items-center gap-2">
          {people.map((person, index) => {
            const status = checkInRailStatus(person);
            const name = person.isSelf ? "You" : person.displayName;
            return (
              <li key={person.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => scrollToIndex(index)}
                  aria-current={index === activeIndex ? "true" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3.5 transition",
                    index === activeIndex
                      ? "border-brand-400 bg-brand-50 text-brand-900"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
                  )}
                >
                  <span className="relative">
                    <Avatar name={name} src={person.avatarUrl} size="sm" className="size-8 text-[11px]" />
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute -bottom-0.5 -end-0.5 size-3 rounded-full ring-2 ring-white",
                        status === "done" ? "bg-brand-500" : "bg-slate-300",
                      )}
                    />
                  </span>
                  <span className="max-w-28 truncate text-sm font-medium">{name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="relative">
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          tabIndex={0}
          role="region"
          aria-label="Check-in columns. Use left and right arrow keys to move between people."
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pb-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-200 focus-visible:ring-offset-2"
        >
          {people.map((person, index) => (
            <div
              key={person.id}
              ref={(element) => {
                columnRefs.current[index] = element;
              }}
              className="w-[82vw] max-w-sm shrink-0 sm:w-[340px]"
            >
              <CheckInPersonColumn person={person} composeHref={composeHref} />
            </div>
          ))}
        </div>

        {people.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => scrollToIndex(activeIndex - 1)}
              disabled={atStart}
              aria-label="Previous person"
              className="absolute -start-3 top-1/2 z-10 hidden size-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:border-slate-300 hover:text-slate-900 disabled:opacity-40 md:grid"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollToIndex(activeIndex + 1)}
              disabled={atEnd}
              aria-label="Next person"
              className="absolute -end-3 top-1/2 z-10 hidden size-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:border-slate-300 hover:text-slate-900 disabled:opacity-40 md:grid"
            >
              <ChevronRight className="size-5" />
            </button>
          </>
        ) : null}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-400 tabular-nums" aria-live="polite">
          {activeIndex + 1} / {people.length}
        </p>
        <div className="flex gap-1.5" aria-hidden="true">
          {people.map((person, index) => (
            <span
              key={person.id}
              className={cn(
                "h-1.5 rounded-full transition-all",
                index === activeIndex ? "w-5 bg-brand-500" : "w-1.5 bg-slate-200",
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
