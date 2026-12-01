"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";

/**
 * The horizontal rail the feed's IRL lines sit in.
 *
 * Every line keeps its own card, so the rail is a scroller rather than a list
 * that wraps: on a phone the cards are swiped, and on a pointer device the two
 * edge buttons move one card at a time. The buttons are only drawn while there
 * is somewhere to go — an arrow that does nothing would be a dead control — and
 * they are labelled for screen readers, with the rail itself named.
 *
 * The buttons are not the only way in: the rail keeps native keyboard scrolling,
 * momentum and scroll snapping, so it still works if JavaScript is slow to
 * hydrate.
 */
export function LineCarousel({ children, label }: { children: ReactNode; label: string }) {
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ overflow: false, atStart: true, atEnd: true });

  const measure = useCallback(() => {
    const element = scroller.current;
    if (!element) return;

    const max = element.scrollWidth - element.clientWidth;
    setEdges({
      overflow: max > 1,
      atStart: element.scrollLeft <= 1,
      atEnd: element.scrollLeft >= max - 1,
    });
  }, []);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;

    measure();

    // A wider window can make the rail overflow, and a narrower one can remove
    // the last card from view; both change which arrows are honest to show.
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const scrollByCard = (direction: 1 | -1) => {
    const element = scroller.current;
    if (!element) return;

    const first = element.firstElementChild;
    const cardWidth = first instanceof HTMLElement ? first.offsetWidth : element.clientWidth;
    element.scrollBy({ left: direction * (cardWidth + 12), behavior: "smooth" });
  };

  return (
    <div className="relative">
      <ul
        ref={scroller}
        aria-label={label}
        onScroll={measure}
        className="flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:thin]"
      >
        {children}
      </ul>

      {edges.overflow && !edges.atStart ? (
        <button
          type="button"
          onClick={() => scrollByCard(-1)}
          aria-label="Previous IRL lines"
          className={cn(
            "absolute left-0 top-1/2 z-10 hidden size-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md transition hover:bg-slate-50 sm:grid",
            FOCUS_RING,
          )}
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
      ) : null}

      {edges.overflow && !edges.atEnd ? (
        <button
          type="button"
          onClick={() => scrollByCard(1)}
          aria-label="Next IRL lines"
          className={cn(
            "absolute right-0 top-1/2 z-10 hidden size-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md transition hover:bg-slate-50 sm:grid",
            FOCUS_RING,
          )}
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
