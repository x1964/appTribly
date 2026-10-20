import type { ReactNode } from "react";

/**
 * The green-bar section heading used on Connections.
 *
 * The vertical bar is decorative and `aria-hidden`; the heading itself carries
 * the name and, when the caller has a real count, the count in quieter type. It
 * is shared by communities, friends and circles so the three sections read as
 * one page rather than three cards that happen to be stacked.
 */
export function BarSectionHeading({
  id,
  title,
  count,
  action,
}: {
  id?: string;
  title: string;
  count?: number;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2
        id={id}
        className="flex min-w-0 items-center gap-2 text-lg font-semibold tracking-tight text-slate-900"
      >
        <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-brand-500" />
        <span className="min-w-0 break-words">{title}</span>
        {typeof count === "number" ? (
          <span className="font-medium text-slate-400 tabular-nums">({count})</span>
        ) : null}
      </h2>
      {action ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>
      ) : null}
    </div>
  );
}
