import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * One section's heading row, shared by the IRL hub and the Meetups surfaces.
 *
 * The row is deliberately wrap-friendly: a real heading ("Meetups in
 * Alexandria"), its exact count and an action ("See all") do not always fit on
 * one 320px line, so the action keeps its own width while the heading wraps
 * inside the remaining space. Before this component the three rows were written
 * separately and drifted — one was bold, one semibold, one had no badge — and the
 * longest heading could push "See all" off the edge.
 *
 * The count is only drawn for a positive number. Zero is silence rather than a
 * badge that claims an empty section is still news, and a null count (a failed
 * read) is never drawn as a zero.
 */
export function SectionHeading({
  id,
  title,
  count,
  countLabel,
  subtitle,
  action,
  className,
}: {
  /** The section's accessible name; also the `aria-labelledby` target. */
  id: string;
  title: string;
  /** A real total, or null when the read failed or the section has no count. */
  count?: number | null;
  /** How the badge should be announced ("4 meetups"); defaults to the number. */
  countLabel?: string;
  /** One short sentence under the heading. */
  subtitle?: string;
  /** A trailing link or control, kept at its natural width. */
  action?: ReactNode;
  className?: string;
}) {
  const showCount = typeof count === "number" && Number.isFinite(count) && count > 0;

  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-x-3 gap-y-2",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <h2
          id={id}
          className="flex flex-wrap items-center gap-2 text-lg font-semibold tracking-tight text-slate-900"
        >
          <span className="min-w-0">{title}</span>
          {showCount ? (
            <span
              aria-label={countLabel ?? `${count} ${count === 1 ? "item" : "items"}`}
              className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-brand-800 ring-1 ring-brand-200"
            >
              {count}
            </span>
          ) : null}
        </h2>

        {subtitle ? (
          <p className="mt-0.5 max-w-prose text-xs leading-relaxed text-slate-500">
            {subtitle}
          </p>
        ) : null}
      </div>

      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
