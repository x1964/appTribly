import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * The heading every community tab shares.
 *
 * One icon tile, one title, one sentence and an optional action on the right, so
 * Posts, Events, Gallery, Members, Experiences and Linked communities open with
 * the same rhythm instead of a different bare `<h2>` each.
 */
export function CommunitySectionHeading({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-800 ring-1 ring-brand-100">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
          {description ? <p className="text-sm text-slate-600">{description}</p> : null}
        </div>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
