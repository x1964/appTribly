"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The "In line" section as a disclosure.
 *
 * The hub is a decision screen: the live lines are useful, but they are not
 * the question the member opened the page to answer. The section therefore
 * starts collapsed to one quiet row — the heading, the real count and a
 * chevron — and the member opens it with one tap. The same control closes it
 * again, so "finished looking" is one tap, not a scroll back to the top.
 *
 * The content is server-rendered and passed in as children: this component
 * owns only the open/closed state, never the data.
 */
export function LiveLinesDisclosure({
  title,
  count,
  countLabel,
  subtitle,
  className,
  children,
}: {
  title: string;
  /** The real total of live lines, drawn as a badge when positive. */
  count: number;
  countLabel: string;
  subtitle: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const showCount = Number.isFinite(count) && count > 0;

  return (
    <section aria-labelledby={`${panelId}-heading`} className={cn("mt-10", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 text-start shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            id={`${panelId}-heading`}
            className="truncate text-sm font-semibold text-slate-900"
          >
            {title}
          </span>
          {showCount ? (
            <span
              aria-label={countLabel}
              className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-brand-800 ring-1 ring-brand-200"
            >
              {count}
            </span>
          ) : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 text-slate-400 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <div id={panelId} className="mt-3">
          <p className="mb-3 text-xs leading-relaxed text-slate-500">{subtitle}</p>
          {children}
        </div>
      ) : null}
    </section>
  );
}
